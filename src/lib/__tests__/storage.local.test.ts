import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LocalDiskStorageProvider } from "../storage/local";

describe("LocalDiskStorageProvider", () => {
  let tmpDir = "";
  let storage: LocalDiskStorageProvider;

  beforeAll(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "clipdeck-storage-"));
    storage = new LocalDiskStorageProvider({
      rootDir: tmpDir,
      baseUrl: "http://localhost:3000",
      signingSecret: "unit-test-secret",
    });
  });

  afterAll(async () => {
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("completes multipart upload, verifies HeadObject size, signs cacheable poster URLs, and deletes objects", async () => {
    const key = "ws-1/proj-1/v1.mp4";
    const { uploadId } = await storage.initMultipartUpload({
      key,
      contentType: "video/mp4",
    });

    const p1 = await storage.writeUploadPart(uploadId, 1, Buffer.from("hello-"));
    const p2 = await storage.writeUploadPart(uploadId, 2, Buffer.from("world"));

    await storage.completeMultipartUpload({
      key,
      uploadId,
      parts: [
        { partNumber: 1, etag: p1.etag },
        { partNumber: 2, etag: p2.etag },
      ],
    });

    const head = await storage.headObject(key);
    expect(head.exists).toBe(true);
    expect(head.sizeBytes).toBe(11);

    const poster1 = await storage.getSignedReadUrl({ key, kind: "poster" });
    const poster2 = await storage.getSignedReadUrl({ key, kind: "poster" });
    expect(poster1.url).toBe(poster2.url);

    await storage.deleteObjects([key]);
    const headAfter = await storage.headObject(key);
    expect(headAfter.exists).toBe(false);
  });

  it("blocks path traversal keys", async () => {
    await expect(
      storage.initMultipartUpload({
        key: "../../etc/passwd",
        contentType: "text/plain",
      })
    ).rejects.toThrow(/Invalid storage key/);
  });
});
