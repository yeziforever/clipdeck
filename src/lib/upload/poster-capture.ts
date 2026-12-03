"use client";

export interface CapturedVideoMeta {
  durationMs: number;
  width: number;
  height: number;
  posterBlob: Blob | null;
  posterPreviewUrl: string | null;
}

/**
 * Samples a 16×16 grid of the canvas to detect solid-black / undecoded frames.
 * Returns { meanLuma, maxLuma } in [0..255].
 */
function measureCanvasBrightness(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): { meanLuma: number; maxLuma: number } {
  const sampleW = Math.min(16, width);
  const sampleH = Math.min(16, height);
  const stepX = Math.max(1, Math.floor(width / sampleW));
  const stepY = Math.max(1, Math.floor(height / sampleH));
  const img = ctx.getImageData(0, 0, width, height).data;

  let sum = 0;
  let maxLuma = 0;
  let count = 0;

  for (let y = Math.floor(stepY / 2); y < height; y += stepY) {
    for (let x = Math.floor(stepX / 2); x < width; x += stepX) {
      const idx = (y * width + x) * 4;
      const r = img[idx] ?? 0;
      const g = img[idx + 1] ?? 0;
      const b = img[idx + 2] ?? 0;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      sum += luma;
      if (luma > maxLuma) maxLuma = luma;
      count += 1;
    }
  }

  return {
    meanLuma: count > 0 ? sum / count : 0,
    maxLuma,
  };
}

/**
 * Extracts duration, native width/height, and a compact aspect-matched poster frame
 * (max 640px on long edge) from a local video File. Automatically probes multiple
 * timestamps and waits for a decoded non-black frame so fade-ins from black never
 * produce a blank black thumbnail.
 */
export function captureVideoMetaAndPoster(
  file: File
): Promise<CapturedVideoMeta> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    let candidateTimes: number[] = [];
    let candidateIdx = 0;
    let bestCanvas: HTMLCanvasElement | null = null;
    let bestScore = -1;

    const finish = (posterBlob: Blob | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      video.onloadedmetadata = null;
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      const result: CapturedVideoMeta = {
        durationMs: Math.max(0, Math.round((video.duration || 0) * 1000)),
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        posterBlob,
        posterPreviewUrl: posterBlob ? URL.createObjectURL(posterBlob) : null,
      };
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(objectUrl);
      resolve(result);
    };

    const encodeAndFinish = (canvas: HTMLCanvasElement | null) => {
      if (!canvas) {
        finish(null);
        return;
      }
      try {
        canvas.toBlob((blob) => finish(blob), "image/webp", 0.82);
      } catch {
        finish(null);
      }
    };

    const safetyTimer = window.setTimeout(() => {
      encodeAndFinish(bestCanvas);
    }, 10_000);

    video.onerror = () => finish(null);

    const tryNextCandidate = () => {
      if (settled) return;
      if (candidateIdx >= candidateTimes.length) {
        encodeAndFinish(bestCanvas);
        return;
      }
      const nextTime = candidateTimes[candidateIdx++]!;
      try {
        video.currentTime = nextTime;
      } catch {
        encodeAndFinish(bestCanvas);
      }
    };

    const captureCurrentFrame = () => {
      if (settled) return;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) {
        tryNextCandidate();
        return;
      }

      // Wait a paint tick so Chromium finishes blitting the decoded frame
      requestAnimationFrame(() => {
        if (settled) return;
        try {
          const maxEdge = 640;
          const scale = Math.min(1, maxEdge / Math.max(vw, vh));
          const cw = Math.max(2, Math.round((vw * scale) / 2) * 2);
          const ch = Math.max(2, Math.round((vh * scale) / 2) * 2);

          const canvas = document.createElement("canvas");
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) {
            tryNextCandidate();
            return;
          }
          ctx.drawImage(video, 0, 0, cw, ch);
          const { meanLuma, maxLuma } = measureCanvasBrightness(ctx, cw, ch);
          const score = meanLuma + maxLuma * 0.25;

          if (score > bestScore) {
            bestScore = score;
            bestCanvas = canvas;
          }

          // Visible non-black frame found — encode immediately
          if (meanLuma >= 14 || maxLuma >= 40) {
            encodeAndFinish(canvas);
            return;
          }

          // Frame is near-black (fade-in or undecoded) — try next timestamp
          tryNextCandidate();
        } catch {
          tryNextCandidate();
        }
      });
    };

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      const maxT = Math.max(0, dur - 0.15);
      const raw =
        dur > 0
          ? [
              Math.min(Math.max(2, dur * 0.12), maxT),
              Math.min(dur * 0.28, maxT),
              Math.min(dur * 0.5, maxT),
              Math.min(0.5, maxT),
            ]
          : [0];
      candidateTimes = Array.from(
        new Set(raw.map((t) => Math.max(0, Number(t.toFixed(2)))))
      );
      candidateIdx = 0;

      if (candidateTimes[0] && candidateTimes[0] > 0) {
        tryNextCandidate();
      } else if (video.readyState >= 2) {
        candidateIdx = 1;
        captureCurrentFrame();
      } else {
        video.onloadeddata = () => {
          candidateIdx = 1;
          captureCurrentFrame();
        };
      }
    };

    video.onseeked = captureCurrentFrame;
    video.src = objectUrl;
  });
}
