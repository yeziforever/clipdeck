import { execFile } from "node:child_process";
import { mkdir, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { assetVersions } from "@/db/schema";
import { GoogleDriveStorageProvider } from "@/lib/storage/gdrive";
import { getCachedFile } from "@/lib/storage/local-cache";
import { LocalDiskStorageProvider } from "@/lib/storage/local";
import type { StorageProvider } from "@/lib/storage/types";

const execFileAsync = promisify(execFile);

export const SCRUB_SPRITE_COLS = 10;
export const SCRUB_SPRITE_ROWS = 6;
export const SCRUB_SPRITE_FRAMES = SCRUB_SPRITE_COLS * SCRUB_SPRITE_ROWS;

// Deduplicate concurrent media processing for the same versionId
const inFlightMediaJobs = new Set<string>();

async function resolveLocalSourcePath(
  storage: StorageProvider,
  storageKey: string
): Promise<string | null> {
  if (storage instanceof LocalDiskStorageProvider) {
    return storage.getLocalFilePath(storageKey);
  }
  if (storage instanceof GoogleDriveStorageProvider) {
    const cached = await getCachedFile(storageKey);
    return cached?.filePath ?? null;
  }
  return null;
}

/**
 * Background FFmpeg media pipeline for Local & Google Drive uploads:
 * 1. Generates a 10×6 (60-frame) WebP hover-scrub sprite sheet (~2-3s).
 * 2. Backfills a crisp poster frame if missing.
 * 3. Transcodes a lightweight 720p faststart H.264 review proxy (`-movflags +faststart`,
 *    1-second keyframe interval `-g 30`) so playback start and frame seeking feel instant
 *    even for 500 MB+ raw camera uploads.
 *
 * Non-fatal: silently exits if FFmpeg is unavailable or the source is not cached locally.
 */
export function scheduleLocalSpriteGeneration(params: {
  workspaceId: string;
  versionId: string;
  storageKey: string;
  durationMs: number;
  hasPoster: boolean;
  hasSprite?: boolean;
  hasProxy?: boolean;
  db?: Database;
  storage?: StorageProvider;
}): void {
  // Never spawn background FFmpeg workers inside automated Vitest runs
  if (process.env.VITEST || process.env.NODE_ENV === "test") return;

  const { storage } = params;
  if (
    !(storage instanceof LocalDiskStorageProvider) &&
    !(storage instanceof GoogleDriveStorageProvider)
  ) {
    return;
  }
  if (inFlightMediaJobs.has(params.versionId)) return;

  inFlightMediaJobs.add(params.versionId);
  const db = params.db ?? getDb();

  void (async () => {
    const tmpDir = path.join(os.tmpdir(), `clipdeck-media-${params.versionId}`);
    try {
      const videoPath = await resolveLocalSourcePath(storage, params.storageKey);
      if (!videoPath) return;

      await mkdir(tmpDir, { recursive: true });
      const durationSec = Math.max(1, (params.durationMs || 10_000) / 1000);

      // Stage 1: 60-frame 10×6 WebP scrub sprite sheet (~2s)
      if (!params.hasSprite) {
        try {
          const fpsVal = (SCRUB_SPRITE_FRAMES / durationSec).toFixed(4);
          const spriteOut = path.join(tmpDir, "sprite-10x6.webp");

          const args: string[] = ["-y", "-v", "error", "-threads", "2"];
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
          if (spriteBytes.byteLength > 0) {
            const spriteKey = `workspaces/${params.workspaceId}/versions/${params.versionId}/sprite-10x6.webp`;
            await storage.putObject({
              key: spriteKey,
              body: spriteBytes,
              contentType: "image/webp",
              cacheControl: "public, max-age=31536000, immutable",
            });
            await db
              .update(assetVersions)
              .set({ spriteKey })
              .where(eq(assetVersions.id, params.versionId));
          }
        } catch {
          // Non-fatal: continue to poster/proxy stages
        }
      }

      // Stage 2: Backfill a crisp poster ONLY if the client hasn't uploaded one yet
      if (!params.hasPoster) {
        try {
          const [freshVersion] = await db
            .select({ posterKey: assetVersions.posterKey })
            .from(assetVersions)
            .where(eq(assetVersions.id, params.versionId))
            .limit(1);
          if (!freshVersion?.posterKey) {
            const posterOut = path.join(tmpDir, "poster.webp");
            const seekSec = Math.min(Math.max(2, durationSec * 0.15), Math.max(0.2, durationSec - 0.2)).toFixed(2);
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
            );

            const posterBytes = await readFile(posterOut);
            if (posterBytes.byteLength > 0) {
              const posterKey = `workspaces/${params.workspaceId}/versions/${params.versionId}/poster-${Date.now()}.webp`;
              await storage.putObject({
                key: posterKey,
                body: posterBytes,
                contentType: "image/webp",
                cacheControl: "public, max-age=31536000, immutable",
              });
              await db
                .update(assetVersions)
                .set({ posterKey })
                .where(eq(assetVersions.id, params.versionId));
            }
          }
        } catch {
          // Non-fatal
        }
      }

      // Stage 3: Faststart 720p H.264 review proxy with 1s GOP keyframes for instant seeking
      if (!params.hasProxy) {
        try {
          const proxyOut = path.join(tmpDir, "proxy-720p.mp4");
          await execFileAsync(
            "ffmpeg",
            [
              "-y",
              "-v",
              "error",
              "-threads",
              "2",
              "-i",
              videoPath,
              "-vf",
              "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
              "-c:v",
              "libx264",
              "-preset",
              "superfast",
              "-crf",
              "24",
              "-g",
              "30",
              "-keyint_min",
              "30",
              "-sc_threshold",
              "0",
              "-pix_fmt",
              "yuv420p",
              "-c:a",
              "aac",
              "-b:a",
              "128k",
              "-movflags",
              "+faststart",
              proxyOut,
            ],
            { timeout: 300_000 }
          );

          const proxyStat = await stat(proxyOut);
          if (proxyStat.size > 0) {
            const proxyKey = `workspaces/${params.workspaceId}/versions/${params.versionId}/proxy-720p.mp4`;
            if (storage instanceof GoogleDriveStorageProvider) {
              await storage.putFile({
                key: proxyKey,
                filePath: proxyOut,
                contentType: "video/mp4",
              });
            } else {
              const proxyBytes = await readFile(proxyOut);
              await storage.putObject({
                key: proxyKey,
                body: proxyBytes,
                contentType: "video/mp4",
                cacheControl: "private, max-age=3600",
              });
            }

            await db
              .update(assetVersions)
              .set({ proxyKey })
              .where(eq(assetVersions.id, params.versionId));
          }
        } catch {
          // Non-fatal: player gracefully uses original storageKey
        }
      }
    } catch {
      // FFmpeg unavailable or unsupported codec — non-fatal
    } finally {
      inFlightMediaJobs.delete(params.versionId);
      await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  })();
}
