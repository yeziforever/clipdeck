import { describe, expect, it } from "vitest";
import {
  formatMilliseconds,
  formatSmpteTimecode,
  formatTimeDisplay,
  frameToSeekTime,
  stepFrame,
  timeToFrame,
  totalFramesForDuration,
} from "../timecode";

describe("timecode math", () => {
  it("converts time to frame and seeks to midpoint (+0.5f) for 30fps", () => {
    const fps = { fpsNum: 30, fpsDen: 1 };
    for (let f = 0; f < 90; f++) {
      const seekTime = frameToSeekTime(f, fps);
      expect(timeToFrame(seekTime, fps)).toBe(f);
    }
  });

  it("handles 29.97 rational FPS (30000/1001) round-trip without drift", () => {
    const fps = { fpsNum: 30000, fpsDen: 1001 };
    for (let f = 0; f < 200; f++) {
      const seekTime = frameToSeekTime(f, fps);
      expect(timeToFrame(seekTime, fps)).toBe(f);
    }
  });

  it("formats Non-Drop-Frame SMPTE with colons", () => {
    const fps = { fpsNum: 30, fpsDen: 1 };
    expect(formatSmpteTimecode(0, fps, false)).toBe("00:00:00:00");
    expect(formatSmpteTimecode(1800, fps, false)).toBe("00:01:00:00");
    expect(formatSmpteTimecode(1801, fps, false)).toBe("00:01:00:01");
  });

  it("formats 29.97 Drop-Frame SMPTE dropping frames 00 and 01 at minute 1, keeping at minute 10", () => {
    const fps = { fpsNum: 30000, fpsDen: 1001 };
    // Frame 1799 is 00:00:59;29, frame 1800 skips 00 & 01 -> 00:01:00;02
    expect(formatSmpteTimecode(1799, fps, true)).toBe("00:00:59;29");
    expect(formatSmpteTimecode(1800, fps, true)).toBe("00:01:00;02");
    // 10th minute (17982 frames) does NOT drop
    expect(formatSmpteTimecode(17982, fps, true)).toBe("00:10:00;00");
  });

  it("falls back to millisecond display for VFR footage", () => {
    const out = formatTimeDisplay({
      timeSec: 65.432,
      fps: { fpsNum: 30, fpsDen: 1 },
      dropFrame: false,
      isVfr: true,
      mode: "smpte",
    });
    expect(out).toBe("01:05.432");
    expect(formatMilliseconds(3_661_005)).toBe("01:01:01.005");
  });

  it("clamps frame stepping to [0, totalFrames - 1]", () => {
    const total = totalFramesForDuration(3, { fpsNum: 30, fpsDen: 1 });
    expect(total).toBe(90);
    expect(stepFrame(0, -1, total)).toBe(0);
    expect(stepFrame(89, 1, total)).toBe(89);
    expect(stepFrame(10, 5, total)).toBe(15);
  });
});
