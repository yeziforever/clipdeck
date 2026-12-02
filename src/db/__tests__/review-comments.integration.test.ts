import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/db";
import {
  assets,
  assetVersions,
  shareLinks,
  users,
  workspaceMembers,
  workspaces,
} from "@/db/schema";
import { withWorkspace } from "@/db/scope";
import { AuthorizationError } from "@/lib/auth/rbac";
import {
  createVersionComment,
  listProjectAssets,
  listVersionComments,
  restoreAsset,
  signAssetMedia,
  softDeleteAsset,
  updateAsset,
  updateComment,
} from "@/lib/review/service";
import { sha256Hex } from "@/lib/security/crypto";
import { LocalDiskStorageProvider } from "@/lib/storage/local";

describe("Review, Comments, Annotations & Media Signing integration (Postgres)", () => {
  const db = getDb();
  const storage = new LocalDiskStorageProvider({
    baseUrl: "http://localhost:3000",
    signingSecret: "review-int-secret",
  });

  const ownerId = `rev_owner_${randomUUID()}`;
  const outsiderId = `rev_outsider_${randomUUID()}`;
  let wsId = "";
  let outsiderWsId = "";
  let projectId = "";
  let assetId = "";
  let versionId = "";

  beforeAll(async () => {
    await db.insert(users).values([
      { id: ownerId, name: "Editor", email: `${ownerId}@test.local` },
      { id: outsiderId, name: "Outsider", email: `${outsiderId}@test.local` },
    ]);

    const [ws] = await db
      .insert(workspaces)
      .values({
        name: "Review WS",
        slug: `rev-ws-${randomUUID().slice(0, 8)}`,
      })
      .returning();
    const [ows] = await db
      .insert(workspaces)
      .values({
        name: "Outsider WS",
        slug: `out-ws-${randomUUID().slice(0, 8)}`,
      })
      .returning();

    wsId = ws!.id;
    outsiderWsId = ows!.id;

    await db.insert(workspaceMembers).values([
      { workspaceId: wsId, userId: ownerId, role: "owner" },
      { workspaceId: outsiderWsId, userId: outsiderId, role: "owner" },
    ]);

    const proj = await withWorkspace(wsId, db).createProject({
      name: "Client Delivery",
    });
    projectId = proj.id;

    const [asset] = await db
      .insert(assets)
      .values({
        workspaceId: wsId,
        projectId,
        title: "reel-01.mp4",
        createdBy: ownerId,
      })
      .returning();
    assetId = asset!.id;

    const [ver] = await db
      .insert(assetVersions)
      .values({
        workspaceId: wsId,
        assetId,
        versionNumber: 1,
        uploadStatus: "ready",
        storageKey: `${wsId}/${projectId}/${assetId}/v1.mp4`,
        posterKey: `${wsId}/${projectId}/${assetId}/v1.poster.webp`,
        spriteKey: `${wsId}/${projectId}/${assetId}/v1.sprite.webp`,
        sizeBytes: 123_456,
        durationMs: 3000,
        fpsNum: 30,
        fpsDen: 1,
        width: 1080,
        height: 1920,
      })
      .returning();
    versionId = ver!.id;

    await db
      .update(assets)
      .set({ activeVersionId: versionId })
      .where(eq(assets.id, assetId));
  });

  afterAll(async () => {
    if (wsId) await db.delete(workspaces).where(eq(workspaces.id, wsId));
    if (outsiderWsId) {
      await db.delete(workspaces).where(eq(workspaces.id, outsiderWsId));
    }
    await db.delete(users).where(eq(users.id, ownerId));
    await db.delete(users).where(eq(users.id, outsiderId));
    await closeDb();
  });

  it("creates frame-pinned comment with SVG annotation, resolves it, and supports updatedSince polling", async () => {
    const before = new Date(Date.now() - 1000);

    const created = await createVersionComment({
      actor: { kind: "user", userId: ownerId, workspaceId: wsId },
      assetVersionId: versionId,
      body: "Tighten cut at frame 15",
      timecodeMs: 500,
      frameNumber: 15,
      annotationJson: {
        version: 1,
        shapes: [
          {
            id: "shp_1",
            type: "arrow",
            color: "#EF4444",
            strokeWidth: 0.005,
            from: [0.2, 0.3],
            to: [0.5, 0.6],
          },
        ],
      },
      db,
    });

    expect(created.frameNumber).toBe(15);
    expect(created.annotationJson?.shapes).toHaveLength(1);

    const polled = await listVersionComments({
      actor: { kind: "user", userId: ownerId, workspaceId: wsId },
      assetVersionId: versionId,
      updatedSince: before,
      db,
    });
    expect(polled.some((c) => c.id === created.id)).toBe(true);

    const resolved = await updateComment({
      userId: ownerId,
      workspaceId: wsId,
      commentId: created.id,
      isResolved: true,
      db,
    });
    expect(resolved.isResolved).toBe(true);
  });

  it("lists project assets with 2h-floored poster URLs, updates status, and supports soft-delete + restore", async () => {
    const grid = await listProjectAssets({
      userId: ownerId,
      workspaceId: wsId,
      projectId,
      db,
      storage,
    });
    expect(grid).toHaveLength(1);
    expect(grid[0]?.posterUrl).toContain("/api/local-storage/object?token=");
    expect(grid[0]?.commentCount).toBe(1);

    const approved = await updateAsset({
      userId: ownerId,
      workspaceId: wsId,
      assetId,
      reviewStatus: "approved",
      db,
    });
    expect(approved.reviewStatus).toBe("approved");

    await softDeleteAsset({ userId: ownerId, workspaceId: wsId, assetId, db });
    const afterDelete = await listProjectAssets({
      userId: ownerId,
      workspaceId: wsId,
      projectId,
      db,
      storage,
    });
    expect(afterDelete).toHaveLength(0);

    await restoreAsset({ userId: ownerId, workspaceId: wsId, assetId, db });
    const afterRestore = await listProjectAssets({
      userId: ownerId,
      workspaceId: wsId,
      projectId,
      db,
      storage,
    });
    expect(afterRestore).toHaveLength(1);
  });

  it("blocks cross-workspace media signing and immediately blocks revoked share links", async () => {
    // Outsider cannot sign media for wsId
    await expect(
      signAssetMedia({
        actor: { kind: "user", userId: outsiderId, workspaceId: outsiderWsId },
        assetVersionId: versionId,
        kind: "video",
        db,
        storage,
      })
    ).rejects.toBeInstanceOf(AuthorizationError);

    // Active share link allows guest media signing
    const [link] = await db
      .insert(shareLinks)
      .values({
        workspaceId: wsId,
        projectId,
        tokenHash: sha256Hex(`token-${randomUUID()}`),
        scopeType: "project",
        allowComments: true,
        allowDownloads: false,
        createdBy: ownerId,
      })
      .returning();

    const guestUrl = await signAssetMedia({
      actor: { kind: "guest", shareLinkId: link!.id, ip: "127.0.0.1" },
      assetVersionId: versionId,
      kind: "video",
      db,
      storage,
    });
    expect(guestUrl.url).toContain("/api/local-storage/object?token=");

    // Downloads disabled -> 403
    await expect(
      signAssetMedia({
        actor: { kind: "guest", shareLinkId: link!.id, ip: "127.0.0.1" },
        assetVersionId: versionId,
        kind: "download",
        db,
        storage,
      })
    ).rejects.toBeInstanceOf(AuthorizationError);

    // Revoke link -> immediately blocks both media signing and commenting
    await db
      .update(shareLinks)
      .set({ revokedAt: new Date() })
      .where(eq(shareLinks.id, link!.id));

    await expect(
      signAssetMedia({
        actor: { kind: "guest", shareLinkId: link!.id, ip: "127.0.0.1" },
        assetVersionId: versionId,
        kind: "video",
        db,
        storage,
      })
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      createVersionComment({
        actor: { kind: "guest", shareLinkId: link!.id, ip: "127.0.0.1" },
        assetVersionId: versionId,
        body: "Should be blocked",
        db,
      })
    ).rejects.toBeInstanceOf(AuthorizationError);
  });
});
