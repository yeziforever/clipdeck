#!/usr/bin/env tsx
/**
 * ClipDeck Local FFmpeg Ingest CLI ($0 Media Worker)
 *
 * Usage:
 *   npx tsx scripts/review-ingest.ts <input-video> --dry-run
 *   npx tsx scripts/review-ingest.ts <input-video> --out ./tmp-proxy
 *
 * Produces:
 *   1. Web-safe CFR 8-bit H.264 +faststart proxy preserving EXACT native aspect ratio
 *      (caps only the long edge at 1920px with even dimensions — never forces 1920x1080)
 *   2. Aspect-matched poster.webp
 *   3. Aspect-matched 10x2 hover-scrub sprite.webp
 *   4. Exact rational FPS, duration, VFR/DF metadata JSON from ffprobe
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

interface FfprobeStream {
  codec_type?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  avg_frame_rate?: string;
  duration?: string;
  tags?: Record<string, string>;
}

interface FfprobeOutput {
  streams?: FfprobeStream[];
  format?: { duration?: string };
}

export interface IngestMetadata {
  sourceFile: string;
  proxyPath: string;
  posterPath: string;
  spritePath: string;
  proxySizeBytes: number;
  durationMs: number;
  fpsNum: number;
  fpsDen: number;
  isVfr: boolean;
  dropFrame: boolean;
  width: number;
  height: number;
}

function parseRational(rate?: string): { num: number; den: number } {
  if (!rate) return { num: 30, den: 1 };
  const [n, d] = rate.split("/").map(Number);
  if (!n || !d || !Number.isFinite(n) || !Number.isFinite(d) || d <= 0) {
    return { num: 30, den: 1 };
  }
  return { num: Math.round(n), den: Math.round(d) };
}

export function probeVideoFile(inputPath: string) {
  const raw = execFileSync(
    "ffprobe",
    [
      "-v",
      "quiet",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      inputPath,
    ],
    { encoding: "utf8" }
  );
  const parsed = JSON.parse(raw) as FfprobeOutput;
  const video = parsed.streams?.find((s) => s.codec_type === "video");
  if (!video) {
    throw new Error(`No video stream found in ${inputPath}`);
  }

  const rFps = parseRational(video.r_frame_rate);
  const avgFps = parseRational(video.avg_frame_rate);
  const rVal = rFps.num / rFps.den;
  const avgVal = avgFps.num / avgFps.den;
  const isVfr = Math.abs(rVal - avgVal) > 0.5;
  const dropFrame =
    (rFps.num === 30000 && rFps.den === 1001) ||
    (rFps.num === 60000 && rFps.den === 1001);
  const durationSec = Number(video.duration ?? parsed.format?.duration ?? 0);

  return {
    width: video.width ?? 0,
    height: video.height ?? 0,
    fpsNum: rFps.num,
    fpsDen: rFps.den,
    isVfr,
    dropFrame,
    durationMs: Math.max(0, Math.round(durationSec * 1000)),
  };
}

export function runLocalIngest(inputPath: string, outDir: string): IngestMetadata {
  const absInput = path.resolve(inputPath);
  const absOut = path.resolve(outDir);
  mkdirSync(absOut, { recursive: true });

  const baseName = path.basename(absInput, path.extname(absInput));
  const proxyPath = path.join(absOut, `${baseName}.proxy.mp4`);
  const posterPath = path.join(absOut, `${baseName}.poster.webp`);
  const spritePath = path.join(absOut, `${baseName}.sprite-10x2.webp`);

  const sourceProbe = probeVideoFile(absInput);

  // Dynamic native-aspect-preserving scale: caps only the long edge at 1920px (even dims)
  const proxyScale =
    "scale=if(gt(iw\\,ih)\\,min(1920\\,iw)\\,-2):if(gt(iw\\,ih)\\,-2\\,min(1920\\,ih))";

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      absInput,
      "-vf",
      proxyScale,
      "-fps_mode",
      "cfr",
      "-c:v",
      "libx264",
      "-profile:v",
      "high",
      "-level",
      "4.1",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "22",
      "-maxrate",
      "4M",
      "-bufsize",
      "8M",
      "-movflags",
      "+faststart",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      proxyPath,
    ],
    { stdio: "pipe" }
  );

  const proxyProbe = probeVideoFile(proxyPath);
  const durationSec = Math.max(0.5, proxyProbe.durationMs / 1000);
  const posterTs = Math.min(1, durationSec * 0.2).toFixed(2);

  // Aspect-matched poster (max 640px on long edge)
  const posterScale =
    "scale=if(gt(iw\\,ih)\\,min(640\\,iw)\\,-2):if(gt(iw\\,ih)\\,-2\\,min(640\\,ih))";
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-ss",
      posterTs,
      "-i",
      proxyPath,
      "-vf",
      posterScale,
      "-frames:v",
      "1",
      posterPath,
    ],
    { stdio: "pipe" }
  );

  // Aspect-matched 10x2 hover-scrub sprite sheet (max 160px on long edge per tile)
  const spriteFps = (20 / durationSec).toFixed(4);
  const spriteScale =
    "scale=if(gt(iw\\,ih)\\,160\\,-2):if(gt(iw\\,ih)\\,-2\\,160)";
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      proxyPath,
      "-vf",
      `fps=${spriteFps},${spriteScale},tile=10x2`,
      "-frames:v",
      "1",
      spritePath,
    ],
    { stdio: "pipe" }
  );

  const metadata: IngestMetadata = {
    sourceFile: absInput,
    proxyPath,
    posterPath,
    spritePath,
    proxySizeBytes: statSync(proxyPath).size,
    durationMs: proxyProbe.durationMs,
    fpsNum: proxyProbe.fpsNum,
    fpsDen: proxyProbe.fpsDen,
    isVfr: sourceProbe.isVfr,
    dropFrame: proxyProbe.dropFrame,
    width: proxyProbe.width,
    height: proxyProbe.height,
  };

  writeFileSync(
    path.join(absOut, `${baseName}.meta.json`),
    JSON.stringify(metadata, null, 2)
  );
  return metadata;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const input = args.find((a) => !a.startsWith("--"));
  if (!input) {
    console.error("Usage: npx tsx scripts/review-ingest.ts <video-file> [--out <dir>]");
    process.exit(1);
  }
  const outIdx = args.indexOf("--out");
  const outDir =
    outIdx >= 0 && args[outIdx + 1]
      ? args[outIdx + 1]!
      : path.join(path.dirname(path.resolve(input)), ".clipdeck-ingest");

  const meta = runLocalIngest(input, outDir);
  console.log(JSON.stringify(meta, null, 2));
}
