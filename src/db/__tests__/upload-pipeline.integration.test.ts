import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/db";
import { users, workspaceMembers, workspaces } from "@/db/schema";
import { withWorkspace } from "@/db/scope";
import { LocalDiskStorageProvider } from "@/lib/storage/local";
import {
  uploadMissingParts,
  type ResumableUploadState,
} from "@/lib/upload/multipart-client";
import {
  abortAssetUpload,
  completeAssetUpload,
  initAssetUpload,
  signUploadParts,
} from "@/lib/upload/service";

describe("Upload pipeline integration (Postgres + LocalDiskStorageProvider)", () => {
  const db = getDb();
  const userId = `upload_user_${randomUUID()}`;
  let wsId = "";
  let projectId = "";
  let tmpDir = "";
  let storage: LocalDiskStorageProvider;

  beforeAll(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "clipdeck-upload-int-"));
    storage = new LocalDiskStorageProvider({
      rootDir: tmpDir,
      baseUrl: "http://localhost:3000",
      signingSecret: "integration-secret",
    });

    await db.insert(users).values({
      id: userId,
      name: "Upload Tester",
      email: `${userId}@test.local`,
    });

    const [ws] = await db
      .insert(workspaces)
      .values({
        name: "Upload Test WS",
        slug: `upload-ws-${randomUUID().slice(0, 8)}`,
        storageQuotaBytes: 100_000,
        storageUsedBytes: 0,
      })
      .returning();
    wsId = ws!.id;

    await db.insert(workspaceMembers).values({
      workspaceId: wsId,
      userId,
      role: "owner",
    });

    const proj = await withWorkspace(wsId, db).createProject({
      name: "Upload Project",
    });
    projectId = proj.id;
  });

  afterAll(async () => {
    if (wsId) await db.delete(workspaces).where(eq(workspaces.id, wsId));
    await db.delete(users).where(eq(users.id, userId));
    if (tmpDir) await rm(tmpDir, { recursive: true, force: true });
    await closeDb();
  });

  it("resumes after mid-transfer disconnect and verifies actual HeadObject bytes (ignoring tampered declared size)", async () => {
    const fileBytes = new Uint8Array(2_500);
    fileBytes.fill(42);

    // Client deliberately declares a smaller tampered size (100 bytes instead of 2500)
    const init = await initAssetUpload({
      userId,
      workspaceId: wsId,
      projectId,
      title: "resume-test.mp4",
      contentType: "video/mp4",
      declaredSizeBytes: 100,
      db,
      storage,
    });

    const state: ResumableUploadState = {
      versionId: init.versionId,
      uploadId: init.uploadId,
      storageKey: init.storageKey,
      partSize: 1000, // 3 parts: 1000 + 1000 + 500
      completedParts: [],
    };

    let failOnceOnPart2 = true;
    const uploadedPartsLog: number[] = [];

    const transport = {
      signParts: async (versionId: string, partNumbers: number[]) => {
        const { urls } = await signUploadParts({
          userId,
          workspaceId: wsId,
          versionId,
          partNumbers,
          db,
          storage,
        });
        return urls;
      },
      uploadPart: async (url: string, chunk: Blob | Uint8Array) => {
        const token = new URL(url).searchParams.get("token")!;
        const partNumber = JSON.parse(
          Buffer.from(token.split(".")[0]!, "base64url").toString("utf8")
        ).partNumber as number;

        if (partNumber === 2 && failOnceOnPart2) {
          failOnceOnPart2 = false;
          throw new Error("Simulated Wi-Fi disconnect");
        }

        uploadedPartsLog.push(partNumber);
        const buf = Buffer.from(chunk as Uint8Array);
        const { etag } = await storage.writeUploadPart(
          init.uploadId,
          partNumber,
          buf
        );
        return etag;
      },
    };

    // First attempt with maxRetries=1 fails on part 2 after part 1 completes
    await expect(
      uploadMissingParts({
        fileSize: fileBytes.byteLength,
        readSlice: (s, e) => fileBytes.subarray(s, e),
        state,
        transport,
        maxRetries: 1,
      })
    ).rejects.toThrow(/Simulated Wi-Fi disconnect/);

    expect(state.completedParts.map((p) => p.partNumber)).toEqual([1]);

    // Resume: skips part 1 and uploads only parts 2 & 3
    const completed = await uploadMissingParts({
      fileSize: fileBytes.byteLength,
      readSlice: (s, e) => fileBytes.subarray(s, e),
      state,
      transport,
      maxRetries: 1,
    });

    expect(uploadedPartsLog).toEqual([1, 2, 3]);
    expect(completed).toHaveLength(3);

    const readyVersion = await completeAssetUpload({
      userId,
      workspaceId: wsId,
      versionId: init.versionId,
      parts: completed,
      durationMs: 3000,
      fpsNum: 30,
      fpsDen: 1,
      isVfr: false,
      dropFrame: false,
      width: 360,
      height: 640,
      db,
      storage,
    });

    // Verified via HeadObject (2500), NOT client's tampered 100
    expect(readyVersion.uploadStatus).toBe("ready");
    expect(readyVersion.sizeBytes).toBe(2500);

    const [wsAfter] = await db
      .select({ storageUsedBytes: workspaces.storageUsedBytes })
      .from(workspaces)
      .where(eq(workspaces.id, wsId));
    expect(wsAfter?.storageUsedBytes).toBe(2500);
  });

  it("aborts multipart upload and marks version failed", async () => {
    const init = await initAssetUpload({
      userId,
      workspaceId: wsId,
      projectId,
      title: "abort-test.mp4",
      contentType: "video/mp4",
      declaredSizeBytes: 500,
      db,
      storage,
    });

    const aborted = await abortAssetUpload({
      userId,
      workspaceId: wsId,
      versionId: init.versionId,
      reason: "User cancelled",
      db,
      storage,
    });

    expect(aborted.uploadStatus).toBe("failed");
    expect(aborted.errorMessage).toBe("User cancelled");
  });
});
