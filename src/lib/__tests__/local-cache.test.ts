import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  deleteCachedFile,
  getCachedFile,
  pruneCacheLru,
  putCachedBuffer,
  putCachedFromParts,
} from "../storage/local-cache";

describe("local-cache (SSD LRU read-through cache)", () => {
  let tmpDir: string;
  const origDir = process.env.CLIPDECK_CACHE_DIR;
  const origMax = process.env.CLIPDECK_CACHE_MAX_BYTES;

  beforeEach(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "clipdeck-cache-test-"));
    process.env.CLIPDECK_CACHE_DIR = tmpDir;
    process.env.CLIPDECK_CACHE_MAX_BYTES = "1024";
  });

  afterEach(async () => {
    if (origDir === undefined) delete process.env.CLIPDECK_CACHE_DIR;
    else process.env.CLIPDECK_CACHE_DIR = origDir;
    if (origMax === undefined) delete process.env.CLIPDECK_CACHE_MAX_BYTES;
    else process.env.CLIPDECK_CACHE_MAX_BYTES = origMax;
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  });

  it("caches buffers, serves hits, and deletes cleanly", async () => {
    const key = "ws/proj/v1.mp4";
    expect(await getCachedFile(key)).toBeNull();

    await putCachedBuffer(key, new Uint8Array([1, 2, 3, 4, 5]));
    const hit = await getCachedFile(key);
    expect(hit).not.toBeNull();
    expect(hit!.sizeBytes).toBe(5);
    const bytes = await readFile(hit!.filePath);
    expect(Array.from(bytes)).toEqual([1, 2, 3, 4, 5]);

    await deleteCachedFile(key);
    expect(await getCachedFile(key)).toBeNull();
  });

  it("assembles multipart files into cache and prunes oldest entries past LRU cap", async () => {
    const partA = path.join(tmpDir, "part-a.bin");
    const partB = path.join(tmpDir, "part-b.bin");
    await writeFile(partA, Buffer.alloc(400, 65));
    await writeFile(partB, Buffer.alloc(400, 66));

    await putCachedFromParts("ws/proj/clip-old.mp4", [partA, partB], 800);
    // Clean up source temp parts before testing cache cap
    await rm(partA, { force: true });
    await rm(partB, { force: true });

    const hitOld = await getCachedFile("ws/proj/clip-old.mp4");
    expect(hitOld?.sizeBytes).toBe(800);

    // Wait 20ms so mtime differs, then write a 600B file (800+600 > 1024 cap)
    await new Promise((r) => setTimeout(r, 25));
    await putCachedBuffer("ws/proj/clip-new.mp4", new Uint8Array(600));
    await pruneCacheLru();

    expect(await getCachedFile("ws/proj/clip-old.mp4")).toBeNull();
    expect((await getCachedFile("ws/proj/clip-new.mp4"))?.sizeBytes).toBe(600);
  });
});
