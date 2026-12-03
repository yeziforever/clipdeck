import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import {
  copyFile,
  mkdir,
  readdir,
  rename,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const DEFAULT_MAX_CACHE_BYTES = 2 * 1024 * 1024 * 1024; // 2 GiB LRU cap
const MAX_SINGLE_CACHED_FILE_BYTES = 1024 * 1024 * 1024; // Don't cache > 1 GiB raw files

const inFlightWarms = new Set<string>();

export function getCacheDir(): string {
  return (
    process.env.CLIPDECK_CACHE_DIR ??
    path.join(process.cwd(), ".clipdeck-cache")
  );
}

function getMaxCacheBytes(): number {
  const raw = Number(process.env.CLIPDECK_CACHE_MAX_BYTES);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_CACHE_BYTES;
}

function cacheFilenameForKey(key: string): string {
  const hash = createHash("sha256").update(key).digest("hex").slice(0, 32);
  const extMatch = /\.[a-z0-9]{1,6}$/i.exec(key);
  const ext = extMatch ? extMatch[0].toLowerCase() : ".bin";
  return `${hash}${ext}`;
}

export function getCacheFilePath(key: string): string {
  return path.join(getCacheDir(), cacheFilenameForKey(key));
}

export interface CachedFileHit {
  filePath: string;
  sizeBytes: number;
}

export async function getCachedFile(
  key: string
): Promise<CachedFileHit | null> {
  const filePath = getCacheFilePath(key);
  try {
    const info = await stat(filePath);
    if (!info.isFile() || info.size <= 0) return null;
    // Touch mtime asynchronously so LRU keeps hot files alive
    const now = new Date();
    void utimes(filePath, now, now).catch(() => {});
    return { filePath, sizeBytes: info.size };
  } catch {
    return null;
  }
}

export async function putCachedBuffer(
  key: string,
  body: Uint8Array
): Promise<string | null> {
  if (
    body.byteLength === 0 ||
    body.byteLength > MAX_SINGLE_CACHED_FILE_BYTES
  ) {
    return null;
  }
  const dir = getCacheDir();
  await mkdir(dir, { recursive: true });
  const finalPath = getCacheFilePath(key);
  const tmpPath = `${finalPath}.${randomUUID().slice(0, 8)}.tmp`;
  try {
    await writeFile(tmpPath, body);
    await rename(tmpPath, finalPath);
    void pruneCacheLru().catch(() => {});
    return finalPath;
  } catch {
    await rm(tmpPath, { force: true }).catch(() => {});
    return null;
  }
}

export async function putCachedFromParts(
  key: string,
  partPaths: string[],
  totalSize: number
): Promise<string | null> {
  if (totalSize <= 0 || totalSize > MAX_SINGLE_CACHED_FILE_BYTES) {
    return null;
  }
  const dir = getCacheDir();
  await mkdir(dir, { recursive: true });
  const finalPath = getCacheFilePath(key);
  const tmpPath = `${finalPath}.${randomUUID().slice(0, 8)}.tmp`;
  try {
    const out = createWriteStream(tmpPath);
    for (const partPath of partPaths) {
      await new Promise<void>((resolve, reject) => {
        const rs = createReadStream(partPath);
        rs.on("error", reject);
        rs.on("end", resolve);
        rs.pipe(out, { end: false });
      });
    }
    await new Promise<void>((resolve, reject) => {
      out.on("error", reject);
      out.end(() => resolve());
    });
    await rename(tmpPath, finalPath);
    void pruneCacheLru().catch(() => {});
    return finalPath;
  } catch {
    await rm(tmpPath, { force: true }).catch(() => {});
    return null;
  }
}

export async function putCachedFromFile(
  key: string,
  srcFilePath: string
): Promise<string | null> {
  try {
    const info = await stat(srcFilePath);
    if (!info.isFile() || info.size <= 0 || info.size > MAX_SINGLE_CACHED_FILE_BYTES) {
      return null;
    }
    const dir = getCacheDir();
    await mkdir(dir, { recursive: true });
    const finalPath = getCacheFilePath(key);
    const tmpPath = `${finalPath}.${randomUUID().slice(0, 8)}.tmp`;
    await copyFile(srcFilePath, tmpPath);
    await rename(tmpPath, finalPath);
    void pruneCacheLru().catch(() => {});
    return finalPath;
  } catch {
    return null;
  }
}

export async function deleteCachedFile(key: string): Promise<void> {
  await rm(getCacheFilePath(key), { force: true }).catch(() => {});
}

/**
 * Deduplicated background cache warm: downloads an object once and writes it
 * atomically into `.clipdeck-cache/` so subsequent Range requests serve in <5ms.
 */
export function scheduleCacheWarm(
  key: string,
  expectedSizeBytes: number,
  fetcher: () => Promise<ReadableStream<Uint8Array> | null>
): void {
  if (
    expectedSizeBytes <= 0 ||
    expectedSizeBytes > MAX_SINGLE_CACHED_FILE_BYTES
  ) {
    return;
  }
  if (inFlightWarms.has(key)) return;
  inFlightWarms.add(key);

  void (async () => {
    const dir = getCacheDir();
    const finalPath = getCacheFilePath(key);
    const tmpPath = `${finalPath}.${randomUUID().slice(0, 8)}.tmp`;
    try {
      const existing = await getCachedFile(key);
      if (existing) return;

      const webStream = await fetcher();
      if (!webStream) return;

      await mkdir(dir, { recursive: true });
      const nodeReadable = Readable.fromWeb(
        webStream as unknown as import("node:stream/web").ReadableStream
      );
      await pipeline(nodeReadable, createWriteStream(tmpPath));
      await rename(tmpPath, finalPath);
      void pruneCacheLru().catch(() => {});
    } catch {
      await rm(tmpPath, { force: true }).catch(() => {});
    } finally {
      inFlightWarms.delete(key);
    }
  })();
}

export async function pruneCacheLru(): Promise<void> {
  const dir = getCacheDir();
  const maxBytes = getMaxCacheBytes();
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return;
  }

  const files: Array<{ filePath: string; size: number; mtimeMs: number }> = [];
  let totalBytes = 0;

  for (const name of entries) {
    if (name.endsWith(".tmp")) continue;
    const filePath = path.join(dir, name);
    try {
      const info = await stat(filePath);
      if (!info.isFile()) continue;
      totalBytes += info.size;
      files.push({ filePath, size: info.size, mtimeMs: info.mtimeMs });
    } catch {
      // Ignore vanished files
    }
  }

  if (totalBytes <= maxBytes) return;

  // Evict oldest-accessed files first
  files.sort((a, b) => a.mtimeMs - b.mtimeMs);
  for (const file of files) {
    if (totalBytes <= maxBytes) break;
    await rm(file.filePath, { force: true }).catch(() => {});
    totalBytes -= file.size;
  }
}
