import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { assets, assetVersions, comments, users } from "@/db/schema";
import { withWorkspace } from "@/db/scope";
import { verifyHmacPayload } from "@/lib/security/crypto";
import { getServerSession } from "@/lib/auth";
import {
  AuthorizationError,
  requireWorkspacePermission,
} from "@/lib/auth/rbac";
import {
  ReviewNotFoundError,
  softDeleteAsset,
  updateAsset,
} from "@/lib/review/service";
import { scheduleLocalSpriteGeneration } from "@/lib/media/sprite-generator";
import { getStorageProvider, GoogleDriveStorageProvider } from "@/lib/storage";

const uuidSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { assetId } = await context.params;
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (
    !uuidSchema.safeParse(assetId).success ||
    !uuidSchema.safeParse(workspaceId).success
  ) {
    return NextResponse.json(
      { error: "Valid assetId and workspaceId are required" },
      { status: 400 }
    );
  }

  try {
    await requireWorkspacePermission({
      userId: session.user.id,
      workspaceId: workspaceId!,
      action: "project:read",
    });

    const db = getDb();
    const [asset] = await db
      .select()
      .from(assets)
      .where(
        and(
          eq(assets.id, assetId),
          eq(assets.workspaceId, workspaceId!),
          isNull(assets.deletedAt)
        )
      )
      .limit(1);

    if (!asset) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }

    const versions = await db
      .select()
      .from(assetVersions)
      .where(
        and(
          eq(assetVersions.assetId, asset.id),
          eq(assetVersions.workspaceId, workspaceId!)
        )
      )
      .orderBy(desc(assetVersions.versionNumber));

    const storage = getStorageProvider();
    const signedVersions = await Promise.all(
      versions.map(async (v) => {
        if (v.uploadStatus === "ready" && (!v.proxyKey || !v.spriteKey)) {
          scheduleLocalSpriteGeneration({
            workspaceId: workspaceId!,
            versionId: v.id,
            storageKey: v.storageKey,
            durationMs: v.durationMs,
            hasPoster: Boolean(v.posterKey),
            hasSprite: Boolean(v.spriteKey),
            hasProxy: Boolean(v.proxyKey),
            db,
            storage,
          });
        }
        return {
          ...v,
          videoUrl:
            v.uploadStatus === "ready"
              ? (
                  await storage.getSignedReadUrl({
                    key: v.storageKey,
                    kind: "video",
                    expiresInSeconds: 3_600,
                  })
                ).url
              : null,
          proxyUrl:
            v.uploadStatus === "ready" && v.proxyKey
              ? (
                  await storage.getSignedReadUrl({
                    key: v.proxyKey,
                    kind: "video",
                    expiresInSeconds: 3_600,
                  })
                ).url
              : null,
          posterUrl: v.posterKey
            ? (
                await storage.getSignedReadUrl({
                  key: v.posterKey,
                  kind: "poster",
                })
              ).url
            : null,
          spriteUrl: v.spriteKey
            ? (
                await storage.getSignedReadUrl({
                  key: v.spriteKey,
                  kind: "sprite",
                })
              ).url
            : null,
        };
      })
    );

    const activeVersionId = asset.activeVersionId ?? versions[0]?.id ?? null;
    const activeComments = activeVersionId
      ? (
          await db
            .select({
              comment: comments,
              authorName: users.name,
            })
            .from(comments)
            .leftJoin(users, eq(comments.authorUserId, users.id))
            .where(
              and(
                eq(comments.assetVersionId, activeVersionId),
                eq(comments.workspaceId, workspaceId!),
                isNull(comments.deletedAt)
              )
            )
            .orderBy(asc(comments.createdAt))
        ).map((r) => ({
          ...r.comment,
          authorName: r.authorName ?? null,
        }))
      : [];

    return NextResponse.json({
      asset,
      versions: signedVersions,
      comments: activeComments,
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    throw err;
  }
}

const patchAssetSchema = z.object({
  workspaceId: z.string().uuid(),
  title: z.string().trim().min(1).max(200).optional(),
  folderId: z.string().uuid().nullable().optional(),
  reviewStatus: z
    .enum(["needs_review", "in_progress", "revisions", "approved"])
    .optional(),
  activeVersionId: z.string().uuid().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { assetId } = await context.params;
  if (!uuidSchema.safeParse(assetId).success) {
    return NextResponse.json({ error: "Invalid assetId" }, { status: 400 });
  }

  const raw: unknown = await request.json().catch(() => null);
  const parsed = patchAssetSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  try {
    const asset = await updateAsset({
      userId: session.user.id,
      assetId,
      ...parsed.data,
    });
    return NextResponse.json({ asset });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof ReviewNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { assetId } = await context.params;
  const searchParams = new URL(request.url).searchParams;
  const workspaceId = searchParams.get("workspaceId");
  const permanent = searchParams.get("permanent") === "true";
  if (
    !uuidSchema.safeParse(assetId).success ||
    !uuidSchema.safeParse(workspaceId).success
  ) {
    return NextResponse.json(
      { error: "Valid assetId and workspaceId are required" },
      { status: 400 }
    );
  }

  try {
    if (permanent) {
      await requireWorkspacePermission({
        userId: session.user.id,
        workspaceId: workspaceId!,
        action: "asset:delete",
      });

      const db = getDb();
      const [existing] = await db
        .select()
        .from(assets)
        .where(
          and(eq(assets.id, assetId), eq(assets.workspaceId, workspaceId!))
        )
        .limit(1);

      if (!existing) {
        return NextResponse.json({ error: "Asset not found" }, { status: 404 });
      }

      const versions = await db
        .select()
        .from(assetVersions)
        .where(
          and(
            eq(assetVersions.assetId, assetId),
            eq(assetVersions.workspaceId, workspaceId!)
          )
        );

      const keys: string[] = [];
      const versionIds: string[] = [];
      let reclaimBytes = 0;
      for (const v of versions) {
        versionIds.push(v.id);
        if (v.storageKey) keys.push(v.storageKey);
        if (v.proxyKey) keys.push(v.proxyKey);
        if (v.posterKey) keys.push(v.posterKey);
        if (v.spriteKey) keys.push(v.spriteKey);
        reclaimBytes += v.sizeBytes ?? 0;
      }

      // Also collect any photo/PDF attachment keys embedded in comments on this asset
      if (versionIds.length > 0) {
        const assetComments = await db
          .select({ body: comments.body })
          .from(comments)
          .where(inArray(comments.assetVersionId, versionIds));
        const secret =
          process.env.SHARE_SESSION_SECRET ?? "dev-local-storage-signing-secret";
        const tokenRe = /[?&]token=([A-Za-z0-9._%-]+)/g;
        for (const c of assetComments) {
          for (const match of c.body.matchAll(tokenRe)) {
            const rawToken = decodeURIComponent(match[1] ?? "");
            const payload = verifyHmacPayload<{ key?: string }>(
              rawToken,
              secret
            );
            if (payload?.key && payload.key.startsWith("attachments/")) {
              keys.push(payload.key);
            }
          }
        }
      }

      if (keys.length > 0 || versionIds.length > 0) {
        const storage = getStorageProvider();
        if (keys.length > 0) {
          await storage.deleteObjects(keys).catch(() => {});
        }
        if (storage instanceof GoogleDriveStorageProvider) {
          for (const vId of versionIds) {
            await storage
              .deleteByPrefix(`workspaces/${workspaceId}/versions/${vId}/`)
              .catch(() => {});
          }
        }
      }

      await db
        .delete(assets)
        .where(
          and(eq(assets.id, assetId), eq(assets.workspaceId, workspaceId!))
        );

      if (reclaimBytes > 0) {
        await withWorkspace(workspaceId!, db)
          .adjustStorageUsage(-reclaimBytes)
          .catch(() => {});
      }

      return NextResponse.json({ purged: true, assetId });
    }

    const asset = await softDeleteAsset({
      userId: session.user.id,
      workspaceId: workspaceId!,
      assetId,
    });
    return NextResponse.json({ asset });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof ReviewNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
}
