import { and, desc, eq } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { assets, assetVersions, workspaces } from "@/db/schema";
import { QuotaExceededError, withWorkspace } from "@/db/scope";
import { requireWorkspacePermission } from "@/lib/auth/rbac";
import { scheduleLocalSpriteGeneration } from "@/lib/media/sprite-generator";
import { PART_SIZE_BYTES } from "@/lib/schemas/upload";
import {
  getStorageProvider,
  type CompletedPart,
  type StorageProvider,
} from "@/lib/storage";

export class UploadNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadNotFoundError";
  }
}

export async function initAssetUpload(params: {
  userId: string;
  workspaceId: string;
  projectId: string;
  folderId?: string | null;
  assetId?: string | null;
  title: string;
  contentType: string;
  declaredSizeBytes: number;
  db?: Database;
  storage?: StorageProvider;
}) {
  const db = params.db ?? getDb();
  const storage = params.storage ?? getStorageProvider();

  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "asset:upload",
    db,
  });

  // Verify project belongs to workspace
  const project = await withWorkspace(params.workspaceId, db).getProject(
    params.projectId
  );
  if (!project) {
    throw new UploadNotFoundError("Project not found in workspace");
  }

  // Pre-check quota against declared size before issuing upload URLs
  const [ws] = await db
    .select({
      storageUsedBytes: workspaces.storageUsedBytes,
      storageQuotaBytes: workspaces.storageQuotaBytes,
    })
    .from(workspaces)
    .where(eq(workspaces.id, params.workspaceId))
    .limit(1);

  if (
    ws &&
    ws.storageUsedBytes + params.declaredSizeBytes > ws.storageQuotaBytes
  ) {
    throw new QuotaExceededError(
      ws.storageUsedBytes,
      ws.storageQuotaBytes,
      params.declaredSizeBytes
    );
  }

  let targetAssetId = params.assetId ?? null;
  let nextVersionNumber = 1;

  if (targetAssetId) {
    const [existingAsset] = await db
      .select({ id: assets.id })
      .from(assets)
      .where(
        and(
          eq(assets.id, targetAssetId),
          eq(assets.workspaceId, params.workspaceId),
          eq(assets.projectId, params.projectId)
        )
      )
      .limit(1);

    if (!existingAsset) {
      throw new UploadNotFoundError("Target asset not found in workspace");
    }

    const [latestVer] = await db
      .select({ versionNumber: assetVersions.versionNumber })
      .from(assetVersions)
      .where(eq(assetVersions.assetId, targetAssetId))
      .orderBy(desc(assetVersions.versionNumber))
      .limit(1);
    nextVersionNumber = (latestVer?.versionNumber ?? 0) + 1;
  } else {
    const [createdAsset] = await db
      .insert(assets)
      .values({
        workspaceId: params.workspaceId,
        projectId: params.projectId,
        folderId: params.folderId ?? null,
        title: params.title,
        createdBy: params.userId,
      })
      .returning();
    targetAssetId = createdAsset!.id;
  }

  const ext = params.contentType.includes("webp") ? "webp" : "mp4";
  const storageKey = `${params.workspaceId}/${params.projectId}/${targetAssetId}/v${nextVersionNumber}.${ext}`;

  const { uploadId } = await storage.initMultipartUpload({
    key: storageKey,
    contentType: params.contentType,
  });

  const [version] = await db
    .insert(assetVersions)
    .values({
      workspaceId: params.workspaceId,
      assetId: targetAssetId,
      versionNumber: nextVersionNumber,
      uploadStatus: "pending_upload",
      storageKey,
      s3UploadId: uploadId,
      sizeBytes: 0,
      uploadedBy: params.userId,
    })
    .returning();

  return {
    assetId: targetAssetId,
    versionId: version!.id,
    versionNumber: nextVersionNumber,
    uploadId,
    storageKey,
    partSize: PART_SIZE_BYTES,
  };
}

export async function signUploadParts(params: {
  userId: string;
  workspaceId: string;
  versionId: string;
  partNumbers: number[];
  db?: Database;
  storage?: StorageProvider;
}) {
  const db = params.db ?? getDb();
  const storage = params.storage ?? getStorageProvider();

  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "asset:upload",
    db,
  });

  const [version] = await db
    .select()
    .from(assetVersions)
    .where(
      and(
        eq(assetVersions.id, params.versionId),
        eq(assetVersions.workspaceId, params.workspaceId)
      )
    )
    .limit(1);

  if (!version || !version.s3UploadId) {
    throw new UploadNotFoundError("Active upload version not found");
  }

  if (version.uploadStatus === "pending_upload") {
    await db
      .update(assetVersions)
      .set({ uploadStatus: "uploading" })
      .where(eq(assetVersions.id, version.id));
  }

  const urls: Record<number, string> = {};
  for (const partNumber of params.partNumbers) {
    const signed = await storage.getUploadPartUrl({
      key: version.storageKey,
      uploadId: version.s3UploadId,
      partNumber,
      expiresInSeconds: 900,
    });
    urls[partNumber] = signed.url;
  }

  return { urls };
}

export async function completeAssetUpload(params: {
  userId: string;
  workspaceId: string;
  versionId: string;
  parts: CompletedPart[];
  posterKey?: string | null;
  spriteKey?: string | null;
  durationMs: number;
  fpsNum: number;
  fpsDen: number;
  isVfr: boolean;
  dropFrame: boolean;
  width: number;
  height: number;
  db?: Database;
  storage?: StorageProvider;
}) {
  const db = params.db ?? getDb();
  const storage = params.storage ?? getStorageProvider();

  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "asset:upload",
    db,
  });

  const [version] = await db
    .select()
    .from(assetVersions)
    .where(
      and(
        eq(assetVersions.id, params.versionId),
        eq(assetVersions.workspaceId, params.workspaceId)
      )
    )
    .limit(1);

  if (!version || !version.s3UploadId) {
    throw new UploadNotFoundError("Upload version not found");
  }

  await storage.completeMultipartUpload({
    key: version.storageKey,
    uploadId: version.s3UploadId,
    parts: params.parts,
  });

  // Never trust client-reported size: always verify actual size via HeadObject
  const head = await storage.headObject(version.storageKey);
  if (!head.exists || head.sizeBytes <= 0) {
    throw new Error("Uploaded object missing or empty after completion");
  }

  // Atomically reserve verified bytes in workspace quota (rolls back object if exceeded)
  try {
    await withWorkspace(params.workspaceId, db).adjustStorageUsage(
      head.sizeBytes
    );
  } catch (err) {
    await storage.deleteObjects([version.storageKey]);
    await db
      .update(assetVersions)
      .set({
        uploadStatus: "failed",
        errorMessage: "Workspace storage quota exceeded on completion",
      })
      .where(eq(assetVersions.id, version.id));
    throw err;
  }

  const [updated] = await db
    .update(assetVersions)
    .set({
      uploadStatus: "ready",
      sizeBytes: head.sizeBytes,
      posterKey: params.posterKey ?? null,
      spriteKey: params.spriteKey ?? null,
      durationMs: params.durationMs,
      fpsNum: params.fpsNum,
      fpsDen: params.fpsDen,
      isVfr: params.isVfr,
      dropFrame: params.dropFrame,
      width: params.width,
      height: params.height,
      s3UploadId: null,
      errorMessage: null,
    })
    .where(eq(assetVersions.id, version.id))
    .returning();

  await db
    .update(assets)
    .set({ activeVersionId: version.id })
    .where(eq(assets.id, version.assetId));

  if (!params.spriteKey) {
    scheduleLocalSpriteGeneration({
      workspaceId: params.workspaceId,
      versionId: version.id,
      storageKey: version.storageKey,
      durationMs: params.durationMs,
      hasPoster: Boolean(params.posterKey),
      db,
      storage,
    });
  }

  return updated!;
}

export async function abortAssetUpload(params: {
  userId: string;
  workspaceId: string;
  versionId: string;
  reason?: string;
  db?: Database;
  storage?: StorageProvider;
}) {
  const db = params.db ?? getDb();
  const storage = params.storage ?? getStorageProvider();

  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "asset:upload",
    db,
  });

  const [version] = await db
    .select()
    .from(assetVersions)
    .where(
      and(
        eq(assetVersions.id, params.versionId),
        eq(assetVersions.workspaceId, params.workspaceId)
      )
    )
    .limit(1);

  if (!version) {
    throw new UploadNotFoundError("Upload version not found");
  }

  if (version.s3UploadId) {
    await storage.abortMultipartUpload({
      key: version.storageKey,
      uploadId: version.s3UploadId,
    });
  }

  const [updated] = await db
    .update(assetVersions)
    .set({
      uploadStatus: "failed",
      s3UploadId: null,
      errorMessage: params.reason ?? "Upload aborted by client",
    })
    .where(eq(assetVersions.id, version.id))
    .returning();

  return updated!;
}
