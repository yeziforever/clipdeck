import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GoogleDriveStorageProvider } from "../storage/gdrive";

describe("GoogleDriveStorageProvider", () => {
  const originalFetch = globalThis.fetch;
  let tmpDir: string | null = null;

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    if (tmpDir) {
      await rm(tmpDir, { recursive: true, force: true });
      tmpDir = null;
    }
  });

  it("uploads staged multipart parts via Google Drive Resumable Upload API and caches fileId", async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "clipdeck-gdrive-test-"));
    const calls: Array<{ url: string; method: string; range: string | null }> = [];

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      const headers = new Headers(init?.headers);
      calls.push({ url, method, range: headers.get("content-range") });

      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(
          JSON.stringify({ access_token: "ya29.mock-token", expires_in: 3600 }),
          { status: 200 }
        );
      }
      if (url.includes("uploadType=resumable")) {
        return new Response(null, {
          status: 200,
          headers: {
            Location: "https://www.googleapis.com/upload/drive/v3/files?upload_id=sess123",
          },
        });
      }
      if (url.includes("upload_id=sess123")) {
        const range = headers.get("content-range") ?? "";
        if (range.startsWith("bytes 0-3/")) {
          return new Response(null, { status: 308 });
        }
        return new Response(JSON.stringify({ id: "drive_file_99" }), {
          status: 200,
        });
      }
      return new Response("Not found", { status: 404 });
    }) as typeof fetch;

    const provider = new GoogleDriveStorageProvider({
      clientId: "cid",
      clientSecret: "csec",
      refreshToken: "rtok",
      folderId: "folder_root",
      tempRoot: tmpDir,
      signingSecret: "test-secret",
    });

    const { uploadId } = await provider.initMultipartUpload({
      key: "workspaces/ws1/assets/a1/v1.mp4",
      contentType: "video/mp4",
    });

    const p1 = await provider.writeUploadPart(uploadId, 1, Buffer.from("ABCD"));
    const p2 = await provider.writeUploadPart(uploadId, 2, Buffer.from("EFGH"));

    await provider.completeMultipartUpload({
      key: "workspaces/ws1/assets/a1/v1.mp4",
      uploadId,
      parts: [
        { partNumber: 1, etag: p1.etag },
        { partNumber: 2, etag: p2.etag },
      ],
    });

    // Verify exact Content-Range headers sent sequentially to Drive
    const chunkCalls = calls.filter((c) => c.url.includes("upload_id=sess123"));
    expect(chunkCalls).toHaveLength(2);
    expect(chunkCalls[0]?.range).toBe("bytes 0-3/8");
    expect(chunkCalls[1]?.range).toBe("bytes 4-7/8");

    // headObject hits in-memory cache immediately with exact byte size
    const head = await provider.headObject("workspaces/ws1/assets/a1/v1.mp4");
    expect(head.exists).toBe(true);
    expect(head.sizeBytes).toBe(8);

    // getSignedReadUrl returns /api/gdrive/object?token=...
    const signed = await provider.getSignedReadUrl({
      key: "workspaces/ws1/assets/a1/v1.mp4",
      kind: "video",
    });
    expect(signed.url).toContain("/api/gdrive/object?token=");
  });
});
