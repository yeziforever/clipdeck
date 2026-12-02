import { execFile } from "node:child_process";
import { mkdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { assetVersions } from "@/db/schema";
import { LocalDiskStorageProvider } from "@/lib/storage/local";
import type { StorageProvider } from "@/lib/storage/types";

const execFileAsync = promisify(execFile);

export const SCRUB_SPRITE_COLS = 10;
export const SCRUB_SPRITE_ROWS = 6;
export const SCRUB_SPRITE_FRAMES = SCRUB_SPRITE_COLS * SCRUB_SPRITE_ROWS;

// Deduplicate concurrent sprite generation for the same versionId
const inFlightSpriteJobs = new Set<string>();

/**
 * Generates a 10x6 (60-frame) WebP hover-scrub sprite sheet (and poster if missing)
 * from a locally stored video using FFmpeg.
 * Uses keyframe-only decoding (`-skip_frame nokey`) for videos >= 20s so even
 * 10+ minute 1080p/4K clips finish in ~2-3 seconds.
 * Non-fatal: silently returns null if FFmpeg is unavailable.
 */
export function scheduleLocalSpriteGeneration(params: {
  workspaceId: string;
  versionId: string;
  storageKey: string;
  durationMs: number;
  hasPoster: boolean;
  db?: Database;
  storage?: StorageProvider;
}): void {
  if (!(params.storage instanceof LocalDiskStorageProvider)) return;
  if (inFlightSpriteJobs.has(params.versionId)) return;

  inFlightSpriteJobs.add(params.versionId);
  const localStorage = params.storage;
  const db = params.db ?? getDb();

  void (async () => {
    const tmpDir = path.join(os.tmpdir(), `clipdeck-sprite-${params.versionId}`);
    try {
      const videoPath = localStorage.getLocalFilePath(params.storageKey);
      await mkdir(tmpDir, { recursive: true });

      const durationSec = Math.max(1, (params.durationMs || 10_000) / 1000);
      const fpsVal = (SCRUB_SPRITE_FRAMES / durationSec).toFixed(4);
      const spriteOut = path.join(tmpDir, "sprite-10x6.webp");

      const args: string[] = ["-y", "-v", "error"];
      if (durationSec >= 20) {
        args.push("-skip_frame", "nokey");
      }
      args.push(
        "-i",
        videoPath,
        "-vf",
        `fps=${fpsVal},scale=180:-2:flags=fast_bilinear,tile=${SCRUB_SPRITE_COLS}x${SCRUB_SPRITE_ROWS}`,
        "-frames:v",
        "1",
        "-c:v",
        "libwebp",
        "-q:v",
        "68",
        spriteOut
      );

      await execFileAsync("ffmpeg", args, { timeout: 90_000 });

      const spriteBytes = await readFile(spriteOut);
      if (spriteBytes.byteLength === 0) return;

      const spriteKey = `workspaces/${params.workspaceId}/versions/${params.versionId}/sprite-10x6.webp`;
      await localStorage.putObject({
        key: spriteKey,
        body: spriteBytes,
        contentType: "image/webp",
        cacheControl: "public, max-age=31536000, immutable",
      });

      const updateFields: { spriteKey: string; posterKey?: string } = {
        spriteKey,
      };

      // Also backfill a crisp poster if missing
      if (!params.hasPoster) {
        const posterOut = path.join(tmpDir, "poster.webp");
        const seekSec = Math.min(2, durationSec * 0.15).toFixed(2);
        await execFileAsync(
          "ffmpeg",
          [
            "-y",
            "-v",
            "error",
            "-ss",
            seekSec,
            "-i",
            videoPath,
            "-frames:v",
            "1",
            "-vf",
            "scale=640:-2",
            "-c:v",
            "libwebp",
            "-q:v",
            "82",
            posterOut,
          ],
          { timeout: 30_000 }
        ).catch(() => {});

        try {
          const posterBytes = await readFile(posterOut);
          if (posterBytes.byteLength > 0) {
            const posterKey = `workspaces/${params.workspaceId}/versions/${params.versionId}/poster.webp`;
            await localStorage.putObject({
              key: posterKey,
              body: posterBytes,
              contentType: "image/webp",
              cacheControl: "public, max-age=31536000, immutable",
            });
            updateFields.posterKey = posterKey;
          }
        } catch {
          // Poster optional
        }
      }

      await db
        .update(assetVersions)
        .set(updateFields)
        .where(eq(assetVersions.id, params.versionId));
    } catch {
      // Non-fatal: fallback to live video hover-scrubbing
    } finally {
      inFlightSpriteJobs.delete(params.versionId);
      await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  })();
}
