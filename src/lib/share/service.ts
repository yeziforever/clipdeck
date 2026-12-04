import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { assets, projects, shareLinkAssets, shareLinks } from "@/db/schema";
import { withWorkspace } from "@/db/scope";
import {
  AuthorizationError,
  requireWorkspacePermission,
} from "@/lib/auth/rbac";
import { mintShareSessionToken } from "@/lib/auth/share-session";
import { RateLimitExceededError, ReviewNotFoundError } from "@/lib/review/service";
import {
  generateSecureToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";

export class InvalidSharePasswordError extends Error {
  constructor() {
    super("Incorrect share link password");
    this.name = "InvalidSharePasswordError";
  }
}

export async function createShareLink(params: {
  userId: string;
  workspaceId: string;
  projectId: string;
  scopeType: "project" | "folder" | "assets";
  folderId?: string | null;
  assetIds?: string[];
  password?: string | null;
  allowComments?: boolean;
  allowDownloads?: boolean;
  expiresAt?: Date | null;
  db?: Database;
}) {
  const db = params.db ?? getDb();
  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "share:manage",
    db,
  });

  const project = await withWorkspace(params.workspaceId, db).getProject(
    params.projectId
  );
  if (!project) {
    throw new ReviewNotFoundError("Project not found in workspace");
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = sha256Hex(rawToken);
  const passwordHash = params.password
    ? await hashPassword(params.password)
    : null;

  const [created] = await db
    .insert(shareLinks)
    .values({
      workspaceId: params.workspaceId,
      projectId: params.projectId,
      tokenHash,
      scopeType: params.scopeType,
      folderId: params.scopeType === "folder" ? (params.folderId ?? null) : null,
      passwordHash,
      allowComments: params.allowComments ?? true,
      allowDownloads: params.allowDownloads ?? false,
      expiresAt: params.expiresAt ?? null,
      createdBy: params.userId,
    })
    .returning();

  if (params.scopeType === "assets" && params.assetIds?.length) {
    await db.insert(shareLinkAssets).values(
      params.assetIds.map((assetId) => ({
        shareLinkId: created!.id,
        assetId,
      }))
    );
  }

  return { shareLink: created!, rawToken };
}

export async function listProjectShareLinks(params: {
  userId: string;
  workspaceId: string;
  projectId: string;
  db?: Database;
}) {
  const db = params.db ?? getDb();
  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "share:manage",
    db,
  });

  return db
    .select({
      id: shareLinks.id,
      projectId: shareLinks.projectId,
      scopeType: shareLinks.scopeType,
      folderId: shareLinks.folderId,
      hasPassword: shareLinks.passwordHash,
      allowComments: shareLinks.allowComments,
      allowDownloads: shareLinks.allowDownloads,
      expiresAt: shareLinks.expiresAt,
      revokedAt: shareLinks.revokedAt,
      createdAt: shareLinks.createdAt,
    })
    .from(shareLinks)
    .where(
      and(
        eq(shareLinks.workspaceId, params.workspaceId),
        eq(shareLinks.projectId, params.projectId)
      )
    )
    .orderBy(desc(shareLinks.createdAt));
}

export async function revokeShareLink(params: {
  userId: string;
  workspaceId: string;
  linkId: string;
  db?: Database;
}) {
  const db = params.db ?? getDb();
  await requireWorkspacePermission({
    userId: params.userId,
    workspaceId: params.workspaceId,
    action: "share:manage",
    db,
  });

  const [updated] = await db
    .update(shareLinks)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(shareLinks.id, params.linkId),
        eq(shareLinks.workspaceId, params.workspaceId)
      )
    )
    .returning();

  if (!updated) throw new ReviewNotFoundError("Share link not found");
  return updated;
}

async function resolveActiveShareLink(rawToken: string, db: Database) {
  const tokenHash = sha256Hex(rawToken);
  const [link] = await db
    .select()
    .from(shareLinks)
    .where(eq(shareLinks.tokenHash, tokenHash))
    .limit(1);

  if (!link) throw new ReviewNotFoundError("Share link not found");
  if (link.revokedAt !== null) {
    throw new AuthorizationError(403, "Share link has been revoked");
  }
  if (link.expiresAt && link.expiresAt.getTime() <= Date.now()) {
    throw new AuthorizationError(403, "Share link has expired");
  }
  return link;
}

export async function getPublicShareView(params: {
  rawToken: string;
  hasValidSession: boolean;
  db?: Database;
}) {
  const db = params.db ?? getDb();
  const link = await resolveActiveShareLink(params.rawToken, db);

  const [project] = await db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(eq(projects.id, link.projectId))
    .limit(1);

  const requiresPassword = link.passwordHash !== null && !params.hasValidSession;
  if (requiresPassword) {
    return {
      shareLinkId: link.id,
      projectName: "Shared Review",
      requiresPassword: true,
      allowComments: link.allowComments,
      allowDownloads: link.allowDownloads,
      assets: [],
    };
  }

  let scopedAssets: Array<typeof assets.$inferSelect> = [];
  if (link.scopeType === "assets") {
    const joins = await db
      .select({ assetId: shareLinkAssets.assetId })
      .from(shareLinkAssets)
      .where(eq(shareLinkAssets.shareLinkId, link.id));
    const ids = joins.map((j) => j.assetId);
    if (ids.length > 0) {
      scopedAssets = await db
        .select()
        .from(assets)
        .where(and(inArray(assets.id, ids), isNull(assets.deletedAt)));
    }
  } else if (link.scopeType === "folder" && link.folderId) {
    scopedAssets = await db
      .select()
      .from(assets)
      .where(
        and(
          eq(assets.projectId, link.projectId),
          eq(assets.folderId, link.folderId),
          isNull(assets.deletedAt)
        )
      );
  } else {
    scopedAssets = await db
      .select()
      .from(assets)
      .where(
        and(eq(assets.projectId, link.projectId), isNull(assets.deletedAt))
      );
  }

  return {
    shareLinkId: link.id,
    // Never disclose internal workspace/project/folder names on public guest links
    projectName: "Shared Review",
    requiresPassword: false,
    allowComments: link.allowComments,
    allowDownloads: link.allowDownloads,
    assets: scopedAssets.map((a) => ({
      id: a.id,
      projectId: "",
      folderId: null,
      title: a.title,
      reviewStatus: a.reviewStatus,
      activeVersionId: a.activeVersionId,
      createdAt: a.createdAt,
    })),
  };
}

export async function verifyShareLinkPassword(params: {
  rawToken: string;
  password?: string;
  guestName?: string;
  ip: string;
  db?: Database;
}) {
  const db = params.db ?? getDb();
  const link = await resolveActiveShareLink(params.rawToken, db);

  if (link.passwordHash) {
    const rl = await checkRateLimit(
      `share_pw:${link.id}:${params.ip}`,
      5,
      15 * 60,
      db
    );
    if (!rl.allowed) {
      throw new RateLimitExceededError(
        "Too many failed password attempts. Try again in 15 minutes."
      );
    }

    const ok = await verifyPassword(params.password ?? "", link.passwordHash);
    if (!ok) {
      throw new InvalidSharePasswordError();
    }
  }

  const sessionToken = mintShareSessionToken({
    shareLinkId: link.id,
    tokenHash: link.tokenHash,
    guestName: params.guestName,
  });

  return {
    shareLinkId: link.id,
    sessionToken,
  };
}
