export interface RationalFps {
  fpsNum: number;
  fpsDen: number;
}

export type TimecodeDisplayMode = "smpte" | "frames" | "seconds";

export function fpsValue({ fpsNum, fpsDen }: RationalFps): number {
  if (fpsDen <= 0 || fpsNum <= 0) return 30;
  return fpsNum / fpsDen;
}

/**
 * Converts a media presentation time (in seconds) to a zero-based integer frame index.
 * Adds a 1e-6 epsilon to guard against floating-point underflow at exact frame boundaries.
 */
export function timeToFrame(timeSec: number, fps: RationalFps): number {
  if (!Number.isFinite(timeSec) || timeSec <= 0) return 0;
  return Math.max(0, Math.floor((timeSec * fps.fpsNum) / fps.fpsDen + 1e-6));
}

/**
 * Converts a zero-based frame index to a seek timestamp centered in the frame's PTS window (+0.5f).
 * Midpoint seeking prevents browser floating-point rounding from snapping back to frame N-1.
 */
export function frameToSeekTime(frame: number, fps: RationalFps): number {
  const safeFrame = Math.max(0, Math.floor(frame));
  return ((safeFrame + 0.5) * fps.fpsDen) / fps.fpsNum;
}

export function totalFramesForDuration(durationSec: number, fps: RationalFps): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 0;
  return Math.max(1, Math.round((durationSec * fps.fpsNum) / fps.fpsDen));
}

export function stepFrame(
  currentFrame: number,
  delta: number,
  totalFrames: number
): number {
  if (totalFrames <= 0) return 0;
  return Math.max(0, Math.min(totalFrames - 1, currentFrame + delta));
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0");
}

function pad3(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(3, "0");
}

/**
 * Formats a frame number as SMPTE timecode.
 * Supports 29.97 / 59.94 Drop-Frame (HH:MM:SS;FF) and Non-Drop-Frame (HH:MM:SS:FF).
 */
export function formatSmpteTimecode(
  frame: number,
  fps: RationalFps,
  dropFrame: boolean
): string {
  const safeFrame = Math.max(0, Math.floor(frame));
  const nominalRate = Math.round(fpsValue(fps));
  const rate = nominalRate > 0 ? nominalRate : 30;

  if (dropFrame && (rate === 30 || rate === 60)) {
    const dropFramesPerMin = rate === 60 ? 4 : 2;
    const framesPer10Min = rate * 600 - dropFramesPerMin * 9; // 17982 for 29.97, 35964 for 59.94
    const framesPerMin = rate * 60 - dropFramesPerMin; // 1798 for 29.97, 3596 for 59.94

    const d = Math.floor(safeFrame / framesPer10Min);
    const m = safeFrame % framesPer10Min;
    const adjusted =
      safeFrame +
      dropFramesPerMin * 9 * d +
      dropFramesPerMin * Math.max(0, Math.floor((m - dropFramesPerMin) / framesPerMin));

    const ff = adjusted % rate;
    const totalSeconds = Math.floor(adjusted / rate);
    const ss = totalSeconds % 60;
    const totalMinutes = Math.floor(totalSeconds / 60);
    const mm = totalMinutes % 60;
    const hh = Math.floor(totalMinutes / 60);

    return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)};${pad2(ff)}`;
  }

  const ff = safeFrame % rate;
  const totalSeconds = Math.floor(safeFrame / rate);
  const ss = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mm = totalMinutes % 60;
  const hh = Math.floor(totalMinutes / 60);

  return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}:${pad2(ff)}`;
}

/**
 * Formats VFR or millisecond-mode timestamps as MM:SS.mmm (or HH:MM:SS.mmm if >= 1 hour).
 */
export function formatMilliseconds(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms));
  const millis = safeMs % 1000;
  const totalSeconds = Math.floor(safeMs / 1000);
  const ss = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mm = totalMinutes % 60;
  const hh = Math.floor(totalMinutes / 60);

  if (hh > 0) {
    return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}.${pad3(millis)}`;
  }
  return `${pad2(mm)}:${pad2(ss)}.${pad3(millis)}`;
}

export function formatShortDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const ss = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mm = totalMinutes % 60;
  const hh = Math.floor(totalMinutes / 60);
  if (hh > 0) {
    return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
  }
  return `${pad2(mm)}:${pad2(ss)}`;
}

export function formatTimeDisplay(params: {
  timeSec: number;
  fps: RationalFps;
  dropFrame: boolean;
  isVfr: boolean;
  mode: TimecodeDisplayMode;
}): string {
  const { timeSec, fps, dropFrame, isVfr, mode } = params;
  if (isVfr || mode === "seconds") {
    return formatMilliseconds(timeSec * 1000);
  }
  const frame = timeToFrame(timeSec, fps);
  if (mode === "frames") {
    return `${frame}f`;
  }
  return formatSmpteTimecode(frame, fps, dropFrame);
}
