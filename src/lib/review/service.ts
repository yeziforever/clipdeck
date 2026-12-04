import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNotNull,
  isNull,
  sql,
} from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { scheduleLocalSpriteGeneration } from "@/lib/media/sprite-generator";
import {
  assets,
  assetVersions,
  comments,
  shareLinkAssets,
  shareLinks,
  users,
} from "@/db/schema";
import {
  AuthorizationError,
  requireWorkspacePermission,
} from "@/lib/auth/rbac";
import type { AnnotationPayload } from "@/lib/schemas/annotation";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  getStorageProvider,
  type SignedReadKind,
  type StorageProvider,
} from "@/lib/storage";

export class ReviewNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReviewNotFoundError";
  }
}

export class RateLimitExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RateLimitExceededError";
  }
}

export type ReviewActor =
  | { kind: "user"; userId: string; workspaceId: string }
  | { kind: "guest"; shareLinkId: string; ip: string; guestName?: string };

async function assertGuestCanAccessAsset(
  shareLinkId: string,
  assetId: string,
  db: Database
) {
  const [link] = await db
    .select()
    .from(shareLinks)
    .where(eq(shareLinks.id, shareLinkId))
    .limit(1);

  if (!link) throw new AuthorizationError(403, "Invalid share session");
  if (link.revokedAt !== null) {
    throw new AuthorizationError(403, "Share link has been revoked");
  }
  if (link.expiresAt && link.expiresAt.getTime() <= Date.now()) {
    throw new AuthorizationError(403, "Share link has expired");
  }

  const [asset] = await db
    .select()
    .from(assets)
    .where(and(eq(assets.id, assetId), isNull(assets.deletedAt)))
    .limit(1);

  if (!asset || asset.projectId !== link.projectId) {
    throw new AuthorizationError(403, "Asset not in share link scope");
  }

  if (link.scopeType === "folder" && asset.folderId !== link.folderId) {
    throw new AuthorizationError(403, "Asset not in shared folder");
  }

  if (link.scopeType === "assets") {
    const [scoped] = await db
      .select()
      .from(shareLinkAssets)
      .where(
        and(
          eq(shareLinkAssets.shareLinkId, link.id),
          eq(shareLinkAssets.assetId, asset.id)
        )
      )
      .limit(1);
    if (!scoped) {
      throw new AuthorizationError(403, "Asset not included in share link");
    }
  }

  return { link, asset };
}

export async function listProjectAssets(params: {
  userId: string;
  workspaceId: string;
  projectId: string;
  folderId?: string | null;
  status?: "needs_review" | "in_progress" | "revisions" | "approved";
  search?: string;
  includeDeleted?: boolean;
  limit?: number;
  db?: Database;
  storage?: StorageProvider;
}) {
  const db = params.db ?? getDb();
  const storage = params.storage ?? getStorageProvider();

  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "project:read",
    db,
  });

  const conditions = [
    eq(assets.workspaceId, params.workspaceId),
    eq(assets.projectId, params.projectId),
    params.includeDeleted
      ? isNotNull(assets.deletedAt)
      : isNull(assets.deletedAt),
  ];

  // Hide in-flight uploads that don't have a completed version yet (the inline upload progress card represents them)
  if (!params.includeDeleted) {
    conditions.push(isNotNull(assets.activeVersionId));
  }

  if (params.folderId) conditions.push(eq(assets.folderId, params.folderId));
  if (params.status) conditions.push(eq(assets.reviewStatus, params.status));
  if (params.search?.trim()) {
    conditions.push(ilike(assets.title, `%${params.search.trim()}%`));
  }

  const assetRows = await db
    .select()
    .from(assets)
    .where(and(...conditions))
    .orderBy(desc(assets.createdAt))
    .limit(Math.min(100, Math.max(1, params.limit ?? 50)));

  if (assetRows.length === 0) return [];

  const assetIds = assetRows.map((a) => a.id);
  const versionRows = await db
    .select()
    .from(assetVersions)
    .where(
      and(
        eq(assetVersions.workspaceId, params.workspaceId),
        inArray(assetVersions.assetId, assetIds)
      )
    )
    .orderBy(desc(assetVersions.versionNumber));

  const versionIds = versionRows.map((v) => v.id);
  const commentCounts =
    versionIds.length > 0
      ? await db
          .select({
            assetVersionId: comments.assetVersionId,
            count: sql<number>`count(*)::int`,
          })
          .from(comments)
          .where(
            and(
              inArray(comments.assetVersionId, versionIds),
              isNull(comments.deletedAt),
              isNull(comments.parentId)
            )
          )
          .groupBy(comments.assetVersionId)
      : [];

  const countByVersion = new Map(
    commentCounts.map((c) => [c.assetVersionId, c.count])
  );

  return Promise.all(
    assetRows.map(async (asset) => {
      const versions = versionRows.filter((v) => v.assetId === asset.id);
      const active =
        versions.find((v) => v.id === asset.activeVersionId) ?? versions[0];

      const posterUrl = active?.posterKey
        ? (
            await storage.getSignedReadUrl({
              key: active.posterKey,
              kind: "poster",
            })
          ).url
        : null;
      const spriteUrl = active?.spriteKey
        ? (
            await storage.getSignedReadUrl({
              key: active.spriteKey,
              kind: "sprite",
            })
          ).url
        : null;

      // One-time background backfill for locally stored clips uploaded before sprite generation
      if (active && !active.spriteKey && active.uploadStatus === "ready") {
        scheduleLocalSpriteGeneration({
          workspaceId: params.workspaceId,
          versionId: active.id,
          storageKey: active.storageKey,
          durationMs: active.durationMs,
          hasPoster: Boolean(active.posterKey),
          db,
          storage,
        });
      }
      const videoUrl =
        !spriteUrl && active?.storageKey && active.uploadStatus === "ready"
          ? (
              await storage.getSignedReadUrl({
                key: active.storageKey,
                kind: "video",
              })
            ).url
          : null;

      return {
        ...asset,
        activeVersion: active ?? null,
        posterUrl,
        spriteUrl,
        videoUrl,
        commentCount: active ? (countByVersion.get(active.id) ?? 0) : 0,
      };
    })
  );
}

export async function updateAsset(params: {
  userId: string;
  workspaceId: string;
  assetId: string;
  title?: string;
  folderId?: string | null;
  reviewStatus?: "needs_review" | "in_progress" | "revisions" | "approved";
  activeVersionId?: string;
  db?: Database;
}) {
  const db = params.db ?? getDb();
  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "asset:update_status",
    db,
  });

  const patch: Partial<typeof assets.$inferInsert> = {};
  if (params.title !== undefined) patch.title = params.title;
  if (params.folderId !== undefined) patch.folderId = params.folderId;
  if (params.reviewStatus !== undefined)
    patch.reviewStatus = params.reviewStatus;
  if (params.activeVersionId !== undefined)
    patch.activeVersionId = params.activeVersionId;

  const [updated] = await db
    .update(assets)
    .set(patch)
    .where(
      and(
        eq(assets.id, params.assetId),
        eq(assets.workspaceId, params.workspaceId),
        isNull(assets.deletedAt)
      )
    )
    .returning();

  if (!updated) throw new ReviewNotFoundError("Asset not found");
  return updated;
}

export async function softDeleteAsset(params: {
  userId: string;
  workspaceId: string;
  assetId: string;
  db?: Database;
}) {
  const db = params.db ?? getDb();
  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "asset:delete",
    db,
  });

  const [updated] = await db
    .update(assets)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(assets.id, params.assetId),
        eq(assets.workspaceId, params.workspaceId),
        isNull(assets.deletedAt)
      )
    )
    .returning();

  if (!updated) throw new ReviewNotFoundError("Asset not found");
  return updated;
}

export async function restoreAsset(params: {
  userId: string;
  workspaceId: string;
  assetId: string;
  db?: Database;
}) {
  const db = params.db ?? getDb();
  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "asset:delete",
    db,
  });

  const [updated] = await db
    .update(assets)
    .set({ deletedAt: null })
    .where(
      and(
        eq(assets.id, params.assetId),
        eq(assets.workspaceId, params.workspaceId),
        isNotNull(assets.deletedAt)
      )
    )
    .returning();

  if (!updated) throw new ReviewNotFoundError("Deleted asset not found");
  return updated;
}

export async function signAssetMedia(params: {
  actor: ReviewActor;
  assetVersionId: string;
  kind: SignedReadKind;
  db?: Database;
  storage?: StorageProvider;
}) {
  const db = params.db ?? getDb();
  const storage = params.storage ?? getStorageProvider();

  const [version] = await db
    .select()
    .from(assetVersions)
    .where(eq(assetVersions.id, params.assetVersionId))
    .limit(1);

  if (!version) throw new ReviewNotFoundError("Asset version not found");

  if (params.actor.kind === "user") {
    if (version.workspaceId !== params.actor.workspaceId) {
      throw new AuthorizationError(403, "Forbidden: cross-workspace media access");
    }
    await requireWorkspacePermission({
      userId: params.actor.userId,
      workspaceId: params.actor.workspaceId,
      action: "asset:stream",
      db,
    });
  } else {
    const { link } = await assertGuestCanAccessAsset(
      params.actor.shareLinkId,
      version.assetId,
      db
    );
    if (params.kind === "download" && !link.allowDownloads) {
      throw new AuthorizationError(403, "Downloads are disabled on this link");
    }
  }

  const key =
    params.kind === "poster"
      ? version.posterKey
      : params.kind === "sprite"
        ? version.spriteKey
        : version.storageKey;

  if (!key) throw new ReviewNotFoundError(`Media key for '${params.kind}' missing`);

  return storage.getSignedReadUrl({
    key,
    kind: params.kind,
    expiresInSeconds:
      params.kind === "poster" || params.kind === "sprite" ? 14_400 : 3_600,
  });
}

export async function listVersionComments(params: {
  actor: ReviewActor;
  assetVersionId: string;
  updatedSince?: Date;
  db?: Database;
}) {
  const db = params.db ?? getDb();

  const [version] = await db
    .select()
    .from(assetVersions)
    .where(eq(assetVersions.id, params.assetVersionId))
    .limit(1);

  if (!version) throw new ReviewNotFoundError("Asset version not found");

  const conditions = [
    eq(comments.assetVersionId, version.id),
    isNull(comments.deletedAt),
  ];

  if (params.actor.kind === "user") {
    if (version.workspaceId !== params.actor.workspaceId) {
      throw new AuthorizationError(403, "Forbidden");
    }
    await requireWorkspacePermission({
      userId: params.actor.userId,
      workspaceId: params.actor.workspaceId,
      action: "project:read",
      db,
    });
  } else {
    const { link } = await assertGuestCanAccessAsset(
      params.actor.shareLinkId,
      version.assetId,
      db
    );
    // Guests never see internal team comments: if comments are disabled on this
    // link return empty; otherwise scope strictly to comments made on this share link.
    if (!link.allowComments) {
      return [];
    }
    conditions.push(eq(comments.shareLinkId, link.id));
  }

  if (params.updatedSince) {
    conditions.push(gt(comments.createdAt, params.updatedSince));
  }

  const rows = await db
    .select({
      comment: comments,
      authorName: users.name,
    })
    .from(comments)
    .leftJoin(users, eq(comments.authorUserId, users.id))
    .where(and(...conditions))
    .orderBy(asc(comments.timecodeMs), asc(comments.createdAt));

  return rows.map((r) => ({
    ...r.comment,
    authorName: r.authorName ?? null,
  }));
}

export async function createVersionComment(params: {
  actor: ReviewActor;
  assetVersionId: string;
  body: string;
  parentId?: string | null;
  timecodeMs?: number | null;
  frameNumber?: number | null;
  annotationJson?: AnnotationPayload | null;
  guestName?: string;
  guestEmail?: string;
  db?: Database;
}) {
  const db = params.db ?? getDb();

  const [version] = await db
    .select()
    .from(assetVersions)
    .where(eq(assetVersions.id, params.assetVersionId))
    .limit(1);

  if (!version) throw new ReviewNotFoundError("Asset version not found");

  let shareLinkId: string | null = null;
  let authorUserId: string | null = null;

  if (params.actor.kind === "user") {
    if (version.workspaceId !== params.actor.workspaceId) {
      throw new AuthorizationError(403, "Forbidden");
    }
    await requireWorkspacePermission({
      userId: params.actor.userId,
      workspaceId: params.actor.workspaceId,
      action: "comment:create",
      db,
    });
    authorUserId = params.actor.userId;
  } else {
    const { link } = await assertGuestCanAccessAsset(
      params.actor.shareLinkId,
      version.assetId,
      db
    );
    if (!link.allowComments) {
      throw new AuthorizationError(403, "Comments are disabled on this link");
    }
    const rl = await checkRateLimit(
      `guest_cmt:${link.id}:${params.actor.ip}`,
      20,
      10 * 60,
      db
    );
    if (!rl.allowed) {
      throw new RateLimitExceededError(
        "Comment rate limit reached. Please wait a few minutes."
      );
    }
    shareLinkId = link.id;
  }

  const [created] = await db
    .insert(comments)
    .values({
      workspaceId: version.workspaceId,
      assetVersionId: version.id,
      parentId: params.parentId ?? null,
      authorUserId,
      guestName:
        params.actor.kind === "guest"
          ? params.guestName ?? params.actor.guestName ?? "Guest"
          : null,
      guestEmail:
        params.actor.kind === "guest" ? params.guestEmail ?? null : null,
      shareLinkId,
      timecodeMs: params.parentId ? null : (params.timecodeMs ?? null),
      frameNumber: params.parentId ? null : (params.frameNumber ?? null),
      body: params.body,
      annotationJson: params.parentId ? null : (params.annotationJson ?? null),
    })
    .returning();

  let authorName: string | null = null;
  if (authorUserId) {
    const [author] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, authorUserId))
      .limit(1);
    authorName = author?.name ?? null;
  }

  return {
    ...created!,
    authorName,
  };
}

export async function updateComment(params: {
  userId: string;
  workspaceId: string;
  commentId: string;
  body?: string;
  isResolved?: boolean;
  db?: Database;
}) {
  const db = params.db ?? getDb();
  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "comment:moderate",
    db,
  });

  const patch: Partial<typeof comments.$inferInsert> = {};
  if (params.body !== undefined) patch.body = params.body;
  if (params.isResolved !== undefined) patch.isResolved = params.isResolved;

  const [updated] = await db
    .update(comments)
    .set(patch)
    .where(
      and(
        eq(comments.id, params.commentId),
        eq(comments.workspaceId, params.workspaceId),
        isNull(comments.deletedAt)
      )
    )
    .returning();

  if (!updated) throw new ReviewNotFoundError("Comment not found");
  return updated;
}

export async function softDeleteComment(params: {
  userId: string;
  workspaceId: string;
  commentId: string;
  db?: Database;
}) {
  const db = params.db ?? getDb();
  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "comment:moderate",
    db,
  });

  const [updated] = await db
    .update(comments)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(comments.id, params.commentId),
        eq(comments.workspaceId, params.workspaceId),
        isNull(comments.deletedAt)
      )
    )
    .returning();

  if (!updated) throw new ReviewNotFoundError("Comment not found");
  return updated;
}
