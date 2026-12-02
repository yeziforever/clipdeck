import { describe, expect, it, vi } from "vitest";
import { createUrlRecoveryController } from "../player/url-recovery";

describe("60-min presigned URL mid-playback recovery", () => {
  it("recovers with a fresh signed URL and preserves playhead position up to maxRetries", async () => {
    const refreshUrl = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce("https://s3.example/video.mp4?sig=fresh1")
      .mockResolvedValueOnce("https://s3.example/video.mp4?sig=fresh2");

    const controller = createUrlRecoveryController({
      maxRetries: 2,
      refreshUrl,
    });

    const r1 = await controller.handleMediaError(12.34);
    expect(r1).toEqual({
      recovered: true,
      newUrl: "https://s3.example/video.mp4?sig=fresh1",
      restoreTimeSec: 12.34,
    });

    const r2 = await controller.handleMediaError(45.67);
    expect(r2).toEqual({
      recovered: true,
      newUrl: "https://s3.example/video.mp4?sig=fresh2",
      restoreTimeSec: 45.67,
    });

    // 3rd error exceeds maxRetries=2
    const r3 = await controller.handleMediaError(45.67);
    expect(r3.recovered).toBe(false);
    expect(r3.error).toMatch(/maximum recovery attempts/i);
    expect(refreshUrl).toHaveBeenCalledTimes(2);
  });
});
