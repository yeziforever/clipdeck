import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/db";
import {
  assets,
  assetVersions,
  rateLimits,
  users,
  workspaceMembers,
  workspaces,
} from "@/db/schema";
import { withWorkspace } from "@/db/scope";
import { AuthorizationError } from "@/lib/auth/rbac";
import { runCleanupJob } from "@/lib/cron/cleanup";
import { RateLimitExceededError } from "@/lib/review/service";
import {
  createShareLink,
  getPublicShareView,
  InvalidSharePasswordError,
  revokeShareLink,
  verifyShareLinkPassword,
} from "@/lib/share/service";
import { LocalDiskStorageProvider } from "@/lib/storage/local";

describe("Share Links, Password Brute-Force Limit & Cleanup Cron integration (Postgres)", () => {
  const db = getDb();
  const ownerId = `p4_owner_${randomUUID()}`;
  const testIp = `10.0.0.${Math.floor(Math.random() * 200) + 1}`;
  let wsId = "";
  let projectId = "";
  let tmpDir = "";
  let storage: LocalDiskStorageProvider;
  let shareLinkIdForRateCleanup = "";

  beforeAll(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "clipdeck-p4-"));
    storage = new LocalDiskStorageProvider({
      rootDir: tmpDir,
      baseUrl: "http://localhost:3000",
      signingSecret: "p4-secret",
    });

    await db.insert(users).values({
      id: ownerId,
      name: "Phase4 Owner",
      email: `${ownerId}@test.local`,
    });

    const [ws] = await db
      .insert(workspaces)
      .values({
        name: "Phase4 WS",
        slug: `p4-ws-${randomUUID().slice(0, 8)}`,
        storageQuotaBytes: 100_000,
        storageUsedBytes: 5_000,
      })
      .returning();
    wsId = ws!.id;

    await db.insert(workspaceMembers).values({
      workspaceId: wsId,
      userId: ownerId,
      role: "owner",
    });

    const proj = await withWorkspace(wsId, db).createProject({
      name: "Share & GC Project",
    });
    projectId = proj.id;
  });

  afterAll(async () => {
    if (shareLinkIdForRateCleanup) {
      await db
        .delete(rateLimits)
        .where(eq(rateLimits.key, `share_pw:${shareLinkIdForRateCleanup}:${testIp}`));
    }
    if (wsId) await db.delete(workspaces).where(eq(workspaces.id, wsId));
    await db.delete(users).where(eq(users.id, ownerId));
    if (tmpDir) await rm(tmpDir, { recursive: true, force: true });
    await closeDb();
  });

  it("enforces password brute-force rate limit (6th wrong password -> 429) and immediate revocation (403)", async () => {
    const { shareLink, rawToken } = await createShareLink({
      userId: ownerId,
      workspaceId: wsId,
      projectId,
      scopeType: "project",
      password: "correct-horse-battery",
      allowComments: true,
      allowDownloads: false,
      db,
    });
    shareLinkIdForRateCleanup = shareLink.id;

    // Raw token is NOT stored in DB (only SHA-256 hash)
    expect(shareLink.tokenHash).not.toBe(rawToken);
    expect(shareLink.tokenHash).toHaveLength(64);

    // Public view requires password before session
    const locked = await getPublicShareView({
      rawToken,
      hasValidSession: false,
      db,
    });
    expect(locked.requiresPassword).toBe(true);

    // 5 wrong attempts return InvalidSharePasswordError (401)
    for (let i = 1; i <= 5; i++) {
      await expect(
        verifyShareLinkPassword({
          rawToken,
          password: "wrong-password",
          ip: testIp,
          db,
        })
      ).rejects.toBeInstanceOf(InvalidSharePasswordError);
    }

    // 6th attempt within 15 min returns RateLimitExceededError (429)
    await expect(
      verifyShareLinkPassword({
        rawToken,
        password: "wrong-password",
        ip: testIp,
        db,
      })
    ).rejects.toBeInstanceOf(RateLimitExceededError);

    // Clean IP verifies correct password
    const verified = await verifyShareLinkPassword({
      rawToken,
      password: "correct-horse-battery",
      guestName: "Client Sarah",
      ip: "10.0.1.99",
      db,
    });
    expect(verified.sessionToken).toContain(".");

    // Revoke link -> immediately throws AuthorizationError (403)
    await revokeShareLink({
      userId: ownerId,
      workspaceId: wsId,
      linkId: shareLink.id,
      db,
    });

    await expect(
      getPublicShareView({ rawToken, hasValidSession: true, db })
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("cleanup cron aborts >24h stale uploads and purges >30d soft-deleted assets + S3 objects + reclaims quota", async () => {
    const now = new Date();
    const olderThan24h = new Date(now.getTime() - 25 * 3_600_000);
    const olderThan30d = new Date(now.getTime() - 31 * 86_400_000);

    // 1. Seed a stale >24h uploading version
    const [staleAsset] = await db
      .insert(assets)
      .values({
        workspaceId: wsId,
        projectId,
        title: "stale-upload.mp4",
      })
      .returning();
    const staleKey = `${wsId}/${projectId}/${staleAsset!.id}/v1.mp4`;
    const { uploadId: staleUploadId } = await storage.initMultipartUpload({
      key: staleKey,
      contentType: "video/mp4",
    });
    const [staleVersion] = await db
      .insert(assetVersions)
      .values({
        workspaceId: wsId,
        assetId: staleAsset!.id,
        versionNumber: 1,
        uploadStatus: "uploading",
        storageKey: staleKey,
        s3UploadId: staleUploadId,
        createdAt: olderThan24h,
      })
      .returning();

    // 2. Seed a >30d soft-deleted asset with a real file in storage
    const [deletedAsset] = await db
      .insert(assets)
      .values({
        workspaceId: wsId,
        projectId,
        title: "expired-deleted.mp4",
        deletedAt: olderThan30d,
      })
      .returning();
    const expiredKey = `${wsId}/${projectId}/${deletedAsset!.id}/v1.mp4`;
    const { uploadId: expUploadId } = await storage.initMultipartUpload({
      key: expiredKey,
      contentType: "video/mp4",
    });
    const p1 = await storage.writeUploadPart(
      expUploadId,
      1,
      Buffer.alloc(2_000, 7)
    );
    await storage.completeMultipartUpload({
      key: expiredKey,
      uploadId: expUploadId,
      parts: [{ partNumber: 1, etag: p1.etag }],
    });
    await db.insert(assetVersions).values({
      workspaceId: wsId,
      assetId: deletedAsset!.id,
      versionNumber: 1,
      uploadStatus: "ready",
      storageKey: expiredKey,
      sizeBytes: 2_000,
    });

    expect((await storage.headObject(expiredKey)).exists).toBe(true);

    // Run cleanup cron
    const summary = await runCleanupJob({ now, db, storage });
    expect(summary.abortedStaleUploads).toBeGreaterThanOrEqual(1);
    expect(summary.purgedAssets).toBeGreaterThanOrEqual(1);
    expect(summary.reclaimedBytes).toBeGreaterThanOrEqual(2_000);

    // Stale upload marked failed
    const [staleAfter] = await db
      .select()
      .from(assetVersions)
      .where(eq(assetVersions.id, staleVersion!.id));
    expect(staleAfter?.uploadStatus).toBe("failed");

    // Expired object physically deleted from storage & quota decremented from 5000 -> 3000
    expect((await storage.headObject(expiredKey)).exists).toBe(false);
    const [wsAfter] = await db
      .select({ storageUsedBytes: workspaces.storageUsedBytes })
      .from(workspaces)
      .where(eq(workspaces.id, wsId));
    expect(wsAfter?.storageUsedBytes).toBe(3_000);
  });
});
