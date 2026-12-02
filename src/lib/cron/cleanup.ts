import { and, eq, inArray, isNotNull, lt } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { assets, assetVersions } from "@/db/schema";
import { withWorkspace } from "@/db/scope";
import { logger } from "@/lib/observability/logger";
import { getStorageProvider, type StorageProvider } from "@/lib/storage";

export interface CleanupSummary {
  abortedStaleUploads: number;
  purgedAssets: number;
  deletedStorageKeys: number;
  reclaimedBytes: number;
}

/**
 * Daily GC job (/api/cron/cleanup):
 * 1. Aborts multipart uploads stuck in pending_upload/uploading for > 24 hours.
 * 2. Hard-deletes soft-deleted assets older than 30 days, deletes S3/local objects,
 *    and atomically releases workspace storage_used_bytes.
 */
export async function runCleanupJob(options?: {
  now?: Date;
  staleUploadHours?: number;
  retentionDays?: number;
  db?: Database;
  storage?: StorageProvider;
}): Promise<CleanupSummary> {
  const db = options?.db ?? getDb();
  const storage = options?.storage ?? getStorageProvider();
  const now = options?.now ?? new Date();
  const staleCutoff = new Date(
    now.getTime() - (options?.staleUploadHours ?? 24) * 3_600_000
  );
  const purgeCutoff = new Date(
    now.getTime() - (options?.retentionDays ?? 30) * 86_400_000
  );

  // 1. Abort stale multipart uploads (>24h)
  const staleVersions = await db
    .select()
    .from(assetVersions)
    .where(
      and(
        inArray(assetVersions.uploadStatus, ["pending_upload", "uploading"]),
        lt(assetVersions.createdAt, staleCutoff)
      )
    );

  let abortedStaleUploads = 0;
  for (const ver of staleVersions) {
    if (ver.s3UploadId) {
      try {
        await storage.abortMultipartUpload({
          key: ver.storageKey,
          uploadId: ver.s3UploadId,
        });
      } catch (err) {
        logger.warn("Failed to abort stale multipart upload in storage", {
          versionId: ver.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    await db
      .update(assetVersions)
      .set({
        uploadStatus: "failed",
        s3UploadId: null,
        errorMessage: "Aborted automatically after 24h inactivity",
      })
      .where(eq(assetVersions.id, ver.id));
    abortedStaleUploads += 1;
  }

  // 2. Purge soft-deleted assets older than 30 days
  const expiredAssets = await db
    .select()
    .from(assets)
    .where(
      and(isNotNull(assets.deletedAt), lt(assets.deletedAt, purgeCutoff))
    );

  let purgedAssets = 0;
  let deletedStorageKeys = 0;
  let reclaimedBytes = 0;

  for (const asset of expiredAssets) {
    const versions = await db
      .select()
      .from(assetVersions)
      .where(eq(assetVersions.assetId, asset.id));

    const keysToDelete: string[] = [];
    let assetBytes = 0;
    for (const v of versions) {
      if (v.storageKey) keysToDelete.push(v.storageKey);
      if (v.posterKey) keysToDelete.push(v.posterKey);
      if (v.spriteKey) keysToDelete.push(v.spriteKey);
      assetBytes += v.sizeBytes;
    }

    if (keysToDelete.length > 0) {
      await storage.deleteObjects(keysToDelete);
      deletedStorageKeys += keysToDelete.length;
    }

    await db.delete(assets).where(eq(assets.id, asset.id));
    if (assetBytes > 0) {
      await withWorkspace(asset.workspaceId, db).adjustStorageUsage(-assetBytes);
      reclaimedBytes += assetBytes;
    }
    purgedAssets += 1;
  }

  const summary: CleanupSummary = {
    abortedStaleUploads,
    purgedAssets,
    deletedStorageKeys,
    reclaimedBytes,
  };
  logger.info("Cleanup cron completed", { ...summary });
  return summary;
}
