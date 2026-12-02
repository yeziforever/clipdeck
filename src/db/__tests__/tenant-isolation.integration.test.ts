import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/db";
import {
  assets,
  assetVersions,
  comments,
  rateLimits,
  users,
  workspaceMembers,
  workspaces,
} from "@/db/schema";
import { QuotaExceededError, withWorkspace } from "@/db/scope";
import {
  AuthorizationError,
  requireWorkspacePermission,
} from "@/lib/auth/rbac";
import { checkRateLimit } from "@/lib/security/rate-limit";

describe("PostgreSQL integration: tenant isolation, quota, rate limits, constraints", () => {
  const db = getDb();
  const userAId = `user_a_${randomUUID()}`;
  const userBId = `user_b_${randomUUID()}`;
  const rateKey = `login:test-${randomUUID()}`;
  let wsAId = "";
  let wsBId = "";

  beforeAll(async () => {
    await db.insert(users).values([
      { id: userAId, name: "Alice", email: `${userAId}@test.local` },
      { id: userBId, name: "Bob", email: `${userBId}@test.local` },
    ]);

    const [wsA] = await db
      .insert(workspaces)
      .values({
        name: "Workspace A",
        slug: `ws-a-${randomUUID().slice(0, 8)}`,
        storageQuotaBytes: 1000,
        storageUsedBytes: 0,
      })
      .returning();
    const [wsB] = await db
      .insert(workspaces)
      .values({
        name: "Workspace B",
        slug: `ws-b-${randomUUID().slice(0, 8)}`,
        storageQuotaBytes: 1000,
        storageUsedBytes: 0,
      })
      .returning();

    wsAId = wsA!.id;
    wsBId = wsB!.id;

    await db.insert(workspaceMembers).values([
      { workspaceId: wsAId, userId: userAId, role: "owner" },
      { workspaceId: wsBId, userId: userBId, role: "owner" },
    ]);
  });

  afterAll(async () => {
    if (wsAId) await db.delete(workspaces).where(eq(workspaces.id, wsAId));
    if (wsBId) await db.delete(workspaces).where(eq(workspaces.id, wsBId));
    await db.delete(users).where(eq(users.id, userAId));
    await db.delete(users).where(eq(users.id, userBId));
    await db.delete(rateLimits).where(eq(rateLimits.key, rateKey));
    await closeDb();
  });

  it("isolates Workspace A from Workspace B projects and folders", async () => {
    const projectB = await withWorkspace(wsBId, db).createProject({
      name: "Secret Client B",
    });

    // Workspace A cannot read, list, create folders in, or delete Workspace B's project
    expect(await withWorkspace(wsAId, db).getProject(projectB.id)).toBeNull();
    expect(await withWorkspace(wsAId, db).listProjects()).toHaveLength(0);
    expect(
      await withWorkspace(wsAId, db).createFolder({
        projectId: projectB.id,
        name: "Injected Folder",
      })
    ).toBeNull();
    expect(
      await withWorkspace(wsAId, db).softDeleteProject(projectB.id)
    ).toBeNull();

    // RBAC blocks userA from Workspace B with 403
    await expect(
      requireWorkspacePermission({
        userId: userAId,
        workspaceId: wsBId,
        action: "project:read",
        db,
      })
    ).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("enforces atomic workspace storage quota and releases bytes cleanly", async () => {
    const repo = withWorkspace(wsAId, db);
    const r1 = await repo.adjustStorageUsage(600);
    expect(r1.storageUsedBytes).toBe(600);

    await expect(repo.adjustStorageUsage(500)).rejects.toBeInstanceOf(
      QuotaExceededError
    );

    const r2 = await repo.adjustStorageUsage(-200);
    expect(r2.storageUsedBytes).toBe(400);
  });

  it("returns allowed=false (429) on the 11th failed login attempt within 15 minutes", async () => {
    for (let i = 1; i <= 10; i++) {
      const res = await checkRateLimit(rateKey, 10, 900, db);
      expect(res.allowed).toBe(true);
      expect(res.count).toBe(i);
    }
    const eleventh = await checkRateLimit(rateKey, 10, 900, db);
    expect(eleventh.allowed).toBe(false);
    expect(eleventh.count).toBe(11);
  });

  it("enforces Postgres CHECK constraint comments_reply_no_pin on replies", async () => {
    const proj = await withWorkspace(wsAId, db).createProject({
      name: "Constraint Test",
    });
    const [asset] = await db
      .insert(assets)
      .values({
        workspaceId: wsAId,
        projectId: proj.id,
        title: "clip.mp4",
      })
      .returning();
    const [ver] = await db
      .insert(assetVersions)
      .values({
        workspaceId: wsAId,
        assetId: asset!.id,
        versionNumber: 1,
        storageKey: "ws/clip.mp4",
      })
      .returning();
    const [rootComment] = await db
      .insert(comments)
      .values({
        workspaceId: wsAId,
        assetVersionId: ver!.id,
        timecodeMs: 1000,
        frameNumber: 30,
        body: "Root comment",
      })
      .returning();

    // Reply WITH timecode_ms must be rejected by Postgres CHECK constraint
    await expect(
      db.insert(comments).values({
        workspaceId: wsAId,
        assetVersionId: ver!.id,
        parentId: rootComment!.id,
        timecodeMs: 1500,
        body: "Illegal pinned reply",
      })
    ).rejects.toThrow();

    // Reply WITHOUT timecode_ms / annotation succeeds
    const [validReply] = await db
      .insert(comments)
      .values({
        workspaceId: wsAId,
        assetVersionId: ver!.id,
        parentId: rootComment!.id,
        body: "Valid reply",
      })
      .returning();
    expect(validReply?.parentId).toBe(rootComment!.id);
  });
});
