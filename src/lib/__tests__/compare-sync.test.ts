import { describe, expect, it } from "vitest";
import { computeFollowerSync } from "../player/compare-sync";

describe("version compare sync math", () => {
  it("does not seek follower when within 45ms tolerance", () => {
    const res = computeFollowerSync({
      masterTimeSec: 1.5,
      followerTimeSec: 1.52,
      followerDurationSec: 3,
    });
    expect(res.shouldSeekFollower).toBe(false);
    expect(res.followerReachedEnd).toBe(false);
  });

  it("triggers drift correction when follower drifts beyond 45ms", () => {
    const res = computeFollowerSync({
      masterTimeSec: 1.5,
      followerTimeSec: 1.38,
      followerDurationSec: 3,
    });
    expect(res.shouldSeekFollower).toBe(true);
    expect(res.targetFollowerTimeSec).toBe(1.5);
  });

  it("clamps follower cleanly when master runs past shorter follower duration", () => {
    const res = computeFollowerSync({
      masterTimeSec: 4.2,
      followerTimeSec: 2.9,
      followerDurationSec: 3,
    });
    expect(res.followerReachedEnd).toBe(true);
    expect(res.targetFollowerTimeSec).toBe(3);
    expect(res.shouldSeekFollower).toBe(true);
  });
});
