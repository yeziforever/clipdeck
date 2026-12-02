export interface VideoRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type NormalizedPoint = [number, number];

/**
 * Computes the exact rendered picture rectangle inside a container using aspect-fit math
 * (matching CSS `object-fit: contain`), excluding letterbox/pillarbox black bars.
 */
export function computeRenderedVideoRect(
  containerW: number,
  containerH: number,
  videoW: number,
  videoH: number
): VideoRect {
  if (
    !Number.isFinite(containerW) ||
    !Number.isFinite(containerH) ||
    !Number.isFinite(videoW) ||
    !Number.isFinite(videoH) ||
    containerW <= 0 ||
    containerH <= 0 ||
    videoW <= 0 ||
    videoH <= 0
  ) {
    return { left: 0, top: 0, width: 0, height: 0 };
  }

  const containerAspect = containerW / containerH;
  const videoAspect = videoW / videoH;

  if (videoAspect > containerAspect) {
    // Letterboxed (black bars top & bottom)
    const width = containerW;
    const height = containerW / videoAspect;
    return {
      left: 0,
      top: (containerH - height) / 2,
      width,
      height,
    };
  }

  // Pillarboxed (black bars left & right — e.g., 9:16 vertical footage)
  const height = containerH;
  const width = containerH * videoAspect;
  return {
    left: (containerW - width) / 2,
    top: 0,
    width,
    height,
  };
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function clientPointToNormalized(
  clientX: number,
  clientY: number,
  svgRect: Pick<DOMRect, "left" | "top" | "width" | "height">
): NormalizedPoint {
  if (svgRect.width <= 0 || svgRect.height <= 0) return [0, 0];
  const nx = clamp01((clientX - svgRect.left) / svgRect.width);
  const ny = clamp01((clientY - svgRect.top) / svgRect.height);
  return [Number(nx.toFixed(4)), Number(ny.toFixed(4))];
}

/**
 * Computes SVG viewBox height for a fixed width of 1000 so strokes render with
 * uniform thickness on both 9:16 and 16:9 videos.
 */
export function computeSvgViewBox(videoW: number, videoH: number): {
  vbWidth: number;
  vbHeight: number;
} {
  const vbWidth = 1000;
  if (videoW <= 0 || videoH <= 0) return { vbWidth, vbHeight: 562.5 };
  return { vbWidth, vbHeight: Number(((vbWidth * videoH) / videoW).toFixed(2)) };
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

/**
 * Formats any video resolution into a clean dynamic aspect ratio label
 * (e.g., 1080x1920 -> "9:16", 1080x1350 -> "4:5", 1080x1080 -> "1:1", 2560x1080 -> "2.37:1").
 */
export function formatAspectRatio(videoW: number, videoH: number): string {
  if (!Number.isFinite(videoW) || !Number.isFinite(videoH) || videoW <= 0 || videoH <= 0) {
    return "—";
  }
  const divisor = gcd(videoW, videoH);
  const rw = Math.round(videoW) / divisor;
  const rh = Math.round(videoH) / divisor;
  if (rw <= 32 && rh <= 32) {
    return `${rw}:${rh}`;
  }
  return `${(videoW / videoH).toFixed(2)}:1`;
}

function perpendicularDistance(
  point: NormalizedPoint,
  lineStart: NormalizedPoint,
  lineEnd: NormalizedPoint
): number {
  const [px, py] = point;
  const [x1, y1] = lineStart;
  const [x2, y2] = lineEnd;
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) {
    return Math.hypot(px - x1, py - y1);
  }
  const num = Math.abs(dy * px - dx * py + x2 * y1 - y2 * x1);
  const den = Math.hypot(dx, dy);
  return num / den;
}

/**
 * Ramer-Douglas-Peucker polyline simplification to keep freehand annotation JSON compact.
 */
export function simplifyPolyline(
  points: NormalizedPoint[],
  epsilon = 0.002,
  maxPoints = 250
): NormalizedPoint[] {
  if (points.length <= 2) return points;

  const rdp = (pts: NormalizedPoint[], eps: number): NormalizedPoint[] => {
    if (pts.length <= 2) return pts;
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    let maxDist = 0;
    let index = 0;

    for (let i = 1; i < pts.length - 1; i++) {
      const dist = perpendicularDistance(pts[i]!, first, last);
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }

    if (maxDist > eps) {
      const left = rdp(pts.slice(0, index + 1), eps);
      const right = rdp(pts.slice(index), eps);
      return [...left.slice(0, -1), ...right];
    }
    return [first, last];
  };

  let simplified = rdp(points, epsilon);
  let currentEps = epsilon;
  while (simplified.length > maxPoints && currentEps < 0.1) {
    currentEps *= 1.5;
    simplified = rdp(points, currentEps);
  }

  if (simplified.length > maxPoints) {
    const step = (simplified.length - 1) / (maxPoints - 1);
    const sampled: NormalizedPoint[] = [];
    for (let i = 0; i < maxPoints; i++) {
      sampled.push(simplified[Math.round(i * step)]!);
    }
    return sampled;
  }

  return simplified;
}
