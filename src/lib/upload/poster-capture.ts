"use client";

export interface CapturedVideoMeta {
  durationMs: number;
  width: number;
  height: number;
  posterBlob: Blob | null;
  posterPreviewUrl: string | null;
}

/**
 * Extracts duration, native width/height, and a compact aspect-matched poster frame
 * (max 640px on long edge) from a local video File without decoding audio or full file RAM.
 */
export function captureVideoMetaAndPoster(
  file: File
): Promise<CapturedVideoMeta> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    const finish = (posterBlob: Blob | null) => {
      const result: CapturedVideoMeta = {
        durationMs: Math.max(0, Math.round((video.duration || 0) * 1000)),
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        posterBlob,
        posterPreviewUrl: posterBlob ? URL.createObjectURL(posterBlob) : null,
      };
      URL.revokeObjectURL(objectUrl);
      resolve(result);
    };

    video.onerror = () => finish(null);

    video.onloadedmetadata = () => {
      const targetTime = Math.min(1, (video.duration || 0) * 0.2);
      if (targetTime > 0 && Number.isFinite(targetTime)) {
        video.currentTime = targetTime;
      } else {
        captureFrame();
      }
    };

    const captureFrame = () => {
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          finish(null);
          return;
        }
        const maxEdge = 640;
        const scale = Math.min(1, maxEdge / Math.max(vw, vh));
        const cw = Math.max(2, Math.round((vw * scale) / 2) * 2);
        const ch = Math.max(2, Math.round((vh * scale) / 2) * 2);

        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(video, 0, 0, cw, ch);
        canvas.toBlob(
          (blob) => finish(blob),
          "image/webp",
          0.82
        );
      } catch {
        finish(null);
      }
    };

    video.onseeked = captureFrame;
    video.src = objectUrl;
  });
}
