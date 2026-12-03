import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { sha256Hex, signHmacPayload } from "@/lib/security/crypto";
import {
  deleteCachedFile,
  putCachedBuffer,
  putCachedFromFile,
  putCachedFromParts,
} from "./local-cache";
import {
  floorToTwoHourWindow,
  type CompletedPart,
  type HeadObjectResult,
  type SignedReadKind,
  type SignedUrlResult,
  type StorageProvider,
} from "./types";

interface CachedDriveFile {
  fileId: string;
  sizeBytes: number;
  contentType: string;
}

interface UploadSessionMeta {
  key: string;
  contentType: string;
}

function assertSafeKey(key: string): string {
  const normalized = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..") || normalized.includes("\0")) {
    throw new Error(`Invalid storage key: ${key}`);
  }
  return normalized;
}

/**
 * Google Drive limits each appProperties key+value pair to 124 UTF-8 bytes.
 * Storing sha256(key) under "ck" is always 66 bytes and collision-free.
 */
function driveKeyHash(safeKey: string): string {
  return sha256Hex(safeKey);
}

/**
 * Zero-dependency Google Drive REST API v3 StorageProvider.
 * Uses OAuth2 refresh_token + Resumable Upload API for multi-GB videos
 * and authenticated HTTP Range 206 streaming via /api/gdrive/object.
 */
export class GoogleDriveStorageProvider implements StorageProvider {
  readonly providerName = "gdrive" as const;

  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly refreshToken: string;
  private readonly folderId: string | null;
  private readonly baseUrl: string;
  private readonly signingSecret: string;
  private readonly tempRoot: string;

  private cachedAccessToken: string | null = null;
  private accessTokenExpiresAt = 0;
  private readonly fileCache = new Map<string, CachedDriveFile>();

  constructor(config?: {
    clientId?: string;
    clientSecret?: string;
    refreshToken?: string;
    folderId?: string | null;
    baseUrl?: string;
    signingSecret?: string;
    tempRoot?: string;
  }) {
    const clientId = config?.clientId ?? process.env.GDRIVE_CLIENT_ID;
    const clientSecret =
      config?.clientSecret ?? process.env.GDRIVE_CLIENT_SECRET;
    const refreshToken =
      config?.refreshToken ?? process.env.GDRIVE_REFRESH_TOKEN;

    if (!clientId || !clientSecret || !refreshToken) {
      throw new Error(
        "Missing GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, or GDRIVE_REFRESH_TOKEN"
      );
    }

    this.clientId = clientId;
    this.clientSecret = clientSecret;
    this.refreshToken = refreshToken;
    this.folderId = config?.folderId ?? process.env.GDRIVE_FOLDER_ID ?? null;
    this.baseUrl =
      config?.baseUrl ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "http://localhost:3000";
    this.signingSecret =
      config?.signingSecret ??
      process.env.SHARE_SESSION_SECRET ??
      "dev-local-storage-signing-secret";
    this.tempRoot =
      config?.tempRoot ?? path.join(os.tmpdir(), "clipdeck-gdrive-uploads");
  }

  private resolveUploadDir(uploadId: string): string {
    const safeId = uploadId.replace(/[^a-zA-Z0-9_-]/g, "");
    return path.resolve(this.tempRoot, safeId);
  }

  async getAccessToken(): Promise<string> {
    if (this.cachedAccessToken && Date.now() < this.accessTokenExpiresAt) {
      return this.cachedAccessToken;
    }

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        refresh_token: this.refreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Google OAuth token refresh failed (${res.status}): ${text}`);
    }

    const data = (await res.json()) as {
      access_token: string;
      expires_in?: number;
    };
    this.cachedAccessToken = data.access_token;
    this.accessTokenExpiresAt =
      Date.now() + Math.max(60, (data.expires_in ?? 3600) - 60) * 1000;
    return data.access_token;
  }

  async resolveFileByKey(key: string): Promise<CachedDriveFile | null> {
    const safeKey = assertSafeKey(key);
    const cached = this.fileCache.get(safeKey);
    if (cached) return cached;

    const token = await this.getAccessToken();
    const keyHash = driveKeyHash(safeKey);
    const q = `appProperties has { key='ck' and value='${keyHash}' } and trashed = false`;
    const url = new URL("https://www.googleapis.com/drive/v3/files");
    url.searchParams.set("q", q);
    url.searchParams.set("fields", "files(id,size,mimeType)");
    url.searchParams.set("pageSize", "1");

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error(`Google Drive lookup failed (${res.status})`);
    }

    const data = (await res.json()) as {
      files?: Array<{ id: string; size?: string; mimeType?: string }>;
    };
    const match = data.files?.[0];
    if (!match) return null;

    const info: CachedDriveFile = {
      fileId: match.id,
      sizeBytes: Number(match.size ?? 0),
      contentType: match.mimeType ?? "application/octet-stream",
    };
    this.fileCache.set(safeKey, info);
    return info;
  }

  async initMultipartUpload(params: {
    key: string;
    contentType: string;
    cacheControl?: string;
  }): Promise<{ uploadId: string }> {
    const safeKey = assertSafeKey(params.key);
    const uploadId = `gdrive_${randomUUID().replace(/-/g, "")}`;
    const dir = this.resolveUploadDir(uploadId);
    await mkdir(dir, { recursive: true });
    const meta: UploadSessionMeta = {
      key: safeKey,
      contentType: params.contentType,
    };
    await writeFile(path.join(dir, "_meta.json"), JSON.stringify(meta));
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
        op: "gdrive_put_part",
        key: safeKey,
        uploadId: params.uploadId,
        partNumber: params.partNumber,
        exp,
      },
      this.signingSecret
    );
    return {
      url: `${this.baseUrl}/api/gdrive/part?token=${encodeURIComponent(token)}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  async writeUploadPart(
    uploadId: string,
    partNumber: number,
    data: Buffer
  ): Promise<{ etag: string }> {
    const dir = this.resolveUploadDir(uploadId);
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, `part-${String(partNumber).padStart(6, "0")}`),
      data
    );
    return { etag: `"gdrive-part-${partNumber}-${data.length}"` };
  }

  async completeMultipartUpload(params: {
    key: string;
    uploadId: string;
    parts: CompletedPart[];
  }): Promise<void> {
    const safeKey = assertSafeKey(params.key);
    const dir = this.resolveUploadDir(params.uploadId);
    const metaRaw = await readFile(path.join(dir, "_meta.json"), "utf8");
    const meta = JSON.parse(metaRaw) as UploadSessionMeta;

    const sortedParts = [...params.parts].sort(
      (a, b) => a.partNumber - b.partNumber
    );

    // Calculate total size from staged part files
    const partPaths: Array<{ filePath: string; size: number }> = [];
    let totalSize = 0;
    for (const part of sortedParts) {
      const partPath = path.join(
        dir,
        `part-${String(part.partNumber).padStart(6, "0")}`
      );
      const info = await stat(partPath);
      partPaths.push({ filePath: partPath, size: info.size });
      totalSize += info.size;
    }

    if (totalSize <= 0) {
      throw new Error("Cannot complete empty Google Drive upload");
    }

    const token = await this.getAccessToken();

    // Start Google Drive Resumable Upload session
    const driveMeta: Record<string, unknown> = {
      name: safeKey.replace(/\//g, "__"),
      mimeType: meta.contentType,
      appProperties: { ck: driveKeyHash(safeKey) },
    };
    if (this.folderId) {
      driveMeta.parents = [this.folderId];
    }

    const initRes = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size,mimeType",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": meta.contentType,
          "X-Upload-Content-Length": String(totalSize),
        },
        body: JSON.stringify(driveMeta),
      }
    );

    if (!initRes.ok) {
      const txt = await initRes.text().catch(() => "");
      throw new Error(
        `Google Drive resumable init failed (${initRes.status}): ${txt}`
      );
    }

    const sessionUrl = initRes.headers.get("location");
    if (!sessionUrl) {
      throw new Error("Google Drive did not return resumable Location header");
    }

    // Stream each staged part sequentially to Drive (16 MiB chunks are multiples of 256 KiB)
    let offset = 0;
    let finalFileId = "";
    for (let i = 0; i < partPaths.length; i++) {
      const { filePath, size } = partPaths[i]!;
      const chunkBuf = await readFile(filePath);
      const rangeEnd = offset + size - 1;
      const chunkRes = await fetch(sessionUrl, {
        method: "PUT",
        headers: {
          "Content-Length": String(size),
          "Content-Range": `bytes ${offset}-${rangeEnd}/${totalSize}`,
        },
        body: chunkBuf,
      });

      const isLast = i === partPaths.length - 1;
      if (isLast) {
        if (!chunkRes.ok) {
          const txt = await chunkRes.text().catch(() => "");
          throw new Error(
            `Google Drive final chunk failed (${chunkRes.status}): ${txt}`
          );
        }
        const created = (await chunkRes.json()) as { id: string };
        finalFileId = created.id;
      } else if (chunkRes.status !== 308 && !chunkRes.ok) {
        const txt = await chunkRes.text().catch(() => "");
        throw new Error(
          `Google Drive chunk ${i + 1} failed (${chunkRes.status}): ${txt}`
        );
      }
      offset += size;
    }

    if (finalFileId) {
      this.fileCache.set(safeKey, {
        fileId: finalFileId,
        sizeBytes: totalSize,
        contentType: meta.contentType,
      });
    }

    // Keep an SSD cache copy of the assembled file for instant <5ms playback & FFmpeg proxy generation
    await putCachedFromParts(
      safeKey,
      partPaths.map((p) => p.filePath),
      totalSize
    ).catch(() => {});

    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }

  async abortMultipartUpload(params: {
    key: string;
    uploadId: string;
  }): Promise<void> {
    await rm(this.resolveUploadDir(params.uploadId), {
      recursive: true,
      force: true,
    }).catch(() => {});
  }

  async putObject(params: {
    key: string;
    body: Uint8Array;
    contentType: string;
    cacheControl?: string;
  }): Promise<void> {
    const safeKey = assertSafeKey(params.key);
    const token = await this.getAccessToken();

    // Remove existing object with same key if updating (e.g. Set Frame as Thumb)
    const existing = await this.resolveFileByKey(safeKey);
    if (existing) {
      await this.deleteObjects([safeKey]);
    }

    const boundary = `clipdeck_${randomUUID().replace(/-/g, "")}`;
    const metadata: Record<string, unknown> = {
      name: safeKey.replace(/\//g, "__"),
      mimeType: params.contentType,
      appProperties: { ck: driveKeyHash(safeKey) },
    };
    if (this.folderId) metadata.parents = [this.folderId];

    const preamble = Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
        metadata
      )}\r\n--${boundary}\r\nContent-Type: ${params.contentType}\r\n\r\n`,
      "utf8"
    );
    const epilogue = Buffer.from(`\r\n--${boundary}--`, "utf8");
    const multipartBody = Buffer.concat([
      preamble,
      Buffer.from(params.body),
      epilogue,
    ]);

    const res = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Google Drive putObject failed (${res.status}): ${txt}`);
    }

    const data = (await res.json()) as { id: string };
    this.fileCache.set(safeKey, {
      fileId: data.id,
      sizeBytes: params.body.byteLength,
      contentType: params.contentType,
    });
    await putCachedBuffer(safeKey, params.body).catch(() => {});
  }

  /**
   * Streams a local file (e.g. a 720p FFmpeg proxy MP4) to Google Drive via
   * Resumable Upload in 16 MiB chunks, and caches it locally in `.clipdeck-cache/`.
   */
  async putFile(params: {
    key: string;
    filePath: string;
    contentType: string;
  }): Promise<void> {
    const safeKey = assertSafeKey(params.key);
    const info = await stat(params.filePath);
    const totalSize = info.size;
    if (totalSize <= 0) {
      throw new Error("Cannot upload empty file to Google Drive");
    }

    const existing = await this.resolveFileByKey(safeKey);
    if (existing) {
      await this.deleteObjects([safeKey]);
    }

    const token = await this.getAccessToken();
    const driveMeta: Record<string, unknown> = {
      name: safeKey.replace(/\//g, "__"),
      mimeType: params.contentType,
      appProperties: { ck: driveKeyHash(safeKey) },
    };
    if (this.folderId) driveMeta.parents = [this.folderId];

    const initRes = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": params.contentType,
          "X-Upload-Content-Length": String(totalSize),
        },
        body: JSON.stringify(driveMeta),
      }
    );
    if (!initRes.ok) {
      const txt = await initRes.text().catch(() => "");
      throw new Error(`Google Drive putFile init failed (${initRes.status}): ${txt}`);
    }
    const sessionUrl = initRes.headers.get("location");
    if (!sessionUrl) {
      throw new Error("Google Drive putFile missing Location header");
    }

    const CHUNK_SIZE = 16 * 1024 * 1024; // 16 MiB (multiple of 256 KiB)
    const fh = await open(params.filePath, "r");
    let offset = 0;
    let finalFileId = "";
    try {
      while (offset < totalSize) {
        const len = Math.min(CHUNK_SIZE, totalSize - offset);
        const buf = Buffer.allocUnsafe(len);
        const { bytesRead } = await fh.read(buf, 0, len, offset);
        const slice = bytesRead === len ? buf : buf.subarray(0, bytesRead);
        const rangeEnd = offset + bytesRead - 1;
        const chunkRes = await fetch(sessionUrl, {
          method: "PUT",
          headers: {
            "Content-Length": String(bytesRead),
            "Content-Range": `bytes ${offset}-${rangeEnd}/${totalSize}`,
          },
          body: slice,
        });

        const isLast = offset + bytesRead >= totalSize;
        if (isLast) {
          if (!chunkRes.ok) {
            const txt = await chunkRes.text().catch(() => "");
            throw new Error(`Google Drive putFile chunk failed (${chunkRes.status}): ${txt}`);
          }
          const created = (await chunkRes.json()) as { id: string };
          finalFileId = created.id;
        } else if (chunkRes.status !== 308 && !chunkRes.ok) {
          const txt = await chunkRes.text().catch(() => "");
          throw new Error(`Google Drive putFile chunk failed (${chunkRes.status}): ${txt}`);
        }
        offset += bytesRead;
      }
    } finally {
      await fh.close();
    }

    if (finalFileId) {
      this.fileCache.set(safeKey, {
        fileId: finalFileId,
        sizeBytes: totalSize,
        contentType: params.contentType,
      });
    }
    await putCachedFromFile(safeKey, params.filePath).catch(() => {});
  }

  async getSignedReadUrl(params: {
    key: string;
    kind: SignedReadKind;
    expiresInSeconds?: number;
    downloadFilename?: string;
  }): Promise<SignedUrlResult> {
    const safeKey = assertSafeKey(params.key);
    const isCacheableStatic =
      params.kind === "poster" || params.kind === "sprite";
    const ttl =
      params.expiresInSeconds ?? (isCacheableStatic ? 86_400 : 14_400);
    const anchorMs = isCacheableStatic
      ? floorToTwoHourWindow().getTime()
      : Date.now();
    const exp = Math.floor(anchorMs / 1000) + ttl;

    const payload: Record<string, string | number> = {
      op: "gdrive_get_object",
      key: safeKey,
      kind: params.kind,
      exp,
    };
    if (params.downloadFilename) {
      payload.filename = params.downloadFilename;
    }

    const token = signHmacPayload(payload, this.signingSecret);
    return {
      url: `${this.baseUrl}/api/gdrive/object?token=${encodeURIComponent(token)}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  async headObject(key: string): Promise<HeadObjectResult> {
    const info = await this.resolveFileByKey(key);
    if (!info) return { exists: false, sizeBytes: 0 };
    return {
      exists: true,
      sizeBytes: info.sizeBytes,
      contentType: info.contentType,
    };
  }

  async deleteObjects(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    const token = await this.getAccessToken();
    for (const key of keys) {
      try {
        const safeKey = assertSafeKey(key);
        const info = await this.resolveFileByKey(safeKey);
        this.fileCache.delete(safeKey);
        await deleteCachedFile(safeKey);
        if (!info) continue;
        await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(info.fileId)}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          }
        );
      } catch {
        // Ignore already-deleted Drive files
      }
    }
  }

  /**
   * Deletes any remaining Drive files whose sanitized name starts with `keyPrefix`
   * (e.g. `workspaces/<wsId>/versions/<versionId>/`) so no superseded posters or
   * derived artifacts can ever be orphaned after permanent asset deletion.
   */
  async deleteByPrefix(keyPrefix: string): Promise<void> {
    const safePrefix = assertSafeKey(keyPrefix).replace(/\//g, "__");
    const token = await this.getAccessToken();
    const escaped = safePrefix.replace(/'/g, "\\'");
    const folderClause = this.folderId ? ` and '${this.folderId}' in parents` : "";
    const q = `name contains '${escaped}'${folderClause} and trashed = false`;
    const url = new URL("https://www.googleapis.com/drive/v3/files");
    url.searchParams.set("q", q);
    url.searchParams.set("fields", "files(id,name)");
    url.searchParams.set("pageSize", "100");

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = (await res.json()) as {
      files?: Array<{ id: string; name?: string }>;
    };
    for (const f of data.files ?? []) {
      if (!f.name?.startsWith(safePrefix)) continue;
      await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      ).catch(() => {});
    }
  }

  async fetchObjectStream(
    key: string,
    rangeHeader: string | null
  ): Promise<{ upstream: Response; info: CachedDriveFile } | null> {
    const info = await this.resolveFileByKey(key);
    if (!info) return null;

    const token = await this.getAccessToken();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (rangeHeader) {
      headers.Range = rangeHeader;
    }

    const upstream = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(info.fileId)}?alt=media`,
      { headers }
    );
    return { upstream, info };
  }

  async getStorageQuota(): Promise<{ usedBytes: number; limitBytes: number }> {
    const token = await this.getAccessToken();
    const res = await fetch(
      "https://www.googleapis.com/drive/v3/about?fields=storageQuota",
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) {
      throw new Error(`Google Drive quota check failed (${res.status})`);
    }
    const data = (await res.json()) as {
      storageQuota?: {
        usage?: string;
        usageInDrive?: string;
        limit?: string;
      };
    };
    const ONE_TB = 1024 ** 4;
    // On Google Workspace for Education orgs, `usage` & `limit` report the whole school's
    // pooled storage (e.g. 100 TB). Prefer `usageInDrive` for the user's own Drive usage
    // and cap pooled org limits (>10 TB) to the per-user 1 TB quota.
    const rawUsed = Number(
      data.storageQuota?.usageInDrive ?? data.storageQuota?.usage ?? 0
    );
    const rawLimit = Number(data.storageQuota?.limit ?? ONE_TB);
    const limitBytes =
      !Number.isFinite(rawLimit) || rawLimit <= 0 || rawLimit > 10 * ONE_TB
        ? ONE_TB
        : rawLimit;
    return {
      usedBytes: Number.isFinite(rawUsed) ? rawUsed : 0,
      limitBytes,
    };
  }
}
