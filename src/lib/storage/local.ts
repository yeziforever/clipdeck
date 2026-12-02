import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { signHmacPayload } from "@/lib/security/crypto";
import {
  floorToTwoHourWindow,
  type CompletedPart,
  type HeadObjectResult,
  type SignedReadKind,
  type SignedUrlResult,
  type StorageProvider,
} from "./types";

function assertSafeKey(key: string): string {
  const normalized = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0")
  ) {
    throw new Error(`Invalid storage key: ${key}`);
  }
  return normalized;
}

export class LocalDiskStorageProvider implements StorageProvider {
  readonly providerName = "local" as const;
  private readonly rootDir: string;
  private readonly baseUrl: string;
  private readonly signingSecret: string;

  constructor(options?: {
    rootDir?: string;
    baseUrl?: string;
    signingSecret?: string;
  }) {
    this.rootDir = path.resolve(
      options?.rootDir ?? process.env.LOCAL_STORAGE_DIR ?? "./.local-storage"
    );
    this.baseUrl =
      options?.baseUrl ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "http://localhost:3000";
    this.signingSecret =
      options?.signingSecret ??
      process.env.SHARE_SESSION_SECRET ??
      "dev-local-storage-signing-secret";
  }

  private resolveObjectPath(key: string): string {
    const safeKey = assertSafeKey(key);
    const full = path.resolve(this.rootDir, "objects", safeKey);
    if (!full.startsWith(path.resolve(this.rootDir, "objects"))) {
      throw new Error("Path traversal blocked");
    }
    return full;
  }

  private resolveMultipartDir(uploadId: string): string {
    const safeId = uploadId.replace(/[^a-zA-Z0-9_-]/g, "");
    return path.resolve(this.rootDir, "multipart", safeId);
  }

  async initMultipartUpload(params: {
    key: string;
    contentType: string;
    cacheControl?: string;
  }): Promise<{ uploadId: string }> {
    assertSafeKey(params.key);
    const uploadId = `local_${randomUUID().replace(/-/g, "")}`;
    const dir = this.resolveMultipartDir(uploadId);
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "_meta.json"),
      JSON.stringify({
        key: params.key,
        contentType: params.contentType,
        cacheControl: params.cacheControl ?? null,
      })
    );
    return { uploadId };
  }

  async getUploadPartUrl(params: {
    key: string;
    uploadId: string;
    partNumber: number;
    expiresInSeconds?: number;
  }): Promise<SignedUrlResult> {
    const safeKey = assertSafeKey(params.key);
    const ttl = params.expiresInSeconds ?? 900;
    const exp = Math.floor(Date.now() / 1000) + ttl;
    const token = signHmacPayload(
      {
        op: "put_part",
        key: safeKey,
        uploadId: params.uploadId,
        partNumber: params.partNumber,
        exp,
      },
      this.signingSecret
    );
    return {
      url: `${this.baseUrl}/api/local-storage/part?token=${encodeURIComponent(token)}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  async writeUploadPart(
    uploadId: string,
    partNumber: number,
    data: Buffer
  ): Promise<{ etag: string }> {
    const dir = this.resolveMultipartDir(uploadId);
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, `part-${String(partNumber).padStart(6, "0")}`),
      data
    );
    return { etag: `"local-part-${partNumber}-${data.length}"` };
  }

  async completeMultipartUpload(params: {
    key: string;
    uploadId: string;
    parts: CompletedPart[];
  }): Promise<void> {
    const dir = this.resolveMultipartDir(params.uploadId);
    const sorted = [...params.parts].sort(
      (a, b) => a.partNumber - b.partNumber
    );
    const buffers: Buffer[] = [];
    for (const part of sorted) {
      const partPath = path.join(
        dir,
        `part-${String(part.partNumber).padStart(6, "0")}`
      );
      buffers.push(await readFile(partPath));
    }
    const targetPath = this.resolveObjectPath(params.key);
    await mkdir(path.dirname(targetPath), { recursive: true });
    await writeFile(targetPath, Buffer.concat(buffers));
    await rm(dir, { recursive: true, force: true });
  }

  async abortMultipartUpload(params: {
    key: string;
    uploadId: string;
  }): Promise<void> {
    const dir = this.resolveMultipartDir(params.uploadId);
    await rm(dir, { recursive: true, force: true });
  }

  async getSignedReadUrl(params: {
    key: string;
    kind: SignedReadKind;
    expiresInSeconds?: number;
    downloadFilename?: string;
  }): Promise<SignedUrlResult> {
    const safeKey = assertSafeKey(params.key);
    const isCacheableThumb =
      params.kind === "poster" || params.kind === "sprite";
    const baseTime = isCacheableThumb
      ? floorToTwoHourWindow().getTime()
      : Date.now();
    const ttl = params.expiresInSeconds ?? (isCacheableThumb ? 14_400 : 3_600);
    const exp = Math.floor(baseTime / 1000) + ttl;

    const payload: Record<string, string | number> = {
      op: "get",
      key: safeKey,
      kind: params.kind,
      exp,
    };
    if (params.downloadFilename) {
      payload.filename = params.downloadFilename;
    }

    const token = signHmacPayload(payload, this.signingSecret);
    return {
      url: `${this.baseUrl}/api/local-storage/object?token=${encodeURIComponent(token)}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  getLocalFilePath(key: string): string {
    return this.resolveObjectPath(key);
  }

  async headObject(key: string): Promise<HeadObjectResult> {
    try {
      const info = await stat(this.resolveObjectPath(key));
      return { exists: true, sizeBytes: info.size };
    } catch {
      return { exists: false, sizeBytes: 0 };
    }
  }

  async putObject(params: {
    key: string;
    body: Uint8Array;
    contentType: string;
    cacheControl?: string;
  }): Promise<void> {
    const outPath = this.resolveObjectPath(params.key);
    await mkdir(path.dirname(outPath), { recursive: true });
    await writeFile(outPath, params.body);
  }

  async deleteObjects(keys: string[]): Promise<void> {
    for (const key of keys) {
      try {
        await rm(this.resolveObjectPath(key), { force: true });
      } catch {
        // Ignore already-deleted objects
      }
    }
  }

  async listMultipartUploads(): Promise<string[]> {
    try {
      return await readdir(path.resolve(this.rootDir, "multipart"));
    } catch {
      return [];
    }
  }
}
