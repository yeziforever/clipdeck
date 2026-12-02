export interface SyncDecision {
  shouldSeekFollower: boolean;
  targetFollowerTimeSec: number;
  followerReachedEnd: boolean;
}

/**
 * Pure drift-correction math for synchronized dual-video Version Compare.
 * Prevents drift > thresholdSec (default 45ms) and safely clamps when versions
 * have differing durations.
 */
export function computeFollowerSync(params: {
  masterTimeSec: number;
  followerTimeSec: number;
  followerDurationSec: number;
  driftThresholdSec?: number;
}): SyncDecision {
  const threshold = params.driftThresholdSec ?? 0.045;
  const safeDuration =
    Number.isFinite(params.followerDurationSec) && params.followerDurationSec > 0
      ? params.followerDurationSec
      : 0;
  const masterTime = Math.max(0, params.masterTimeSec);

  if (safeDuration > 0 && masterTime >= safeDuration) {
    return {
      shouldSeekFollower: Math.abs(params.followerTimeSec - safeDuration) > threshold,
      targetFollowerTimeSec: safeDuration,
      followerReachedEnd: true,
    };
  }

  const drift = Math.abs(params.followerTimeSec - masterTime);
  return {
    shouldSeekFollower: drift > threshold,
    targetFollowerTimeSec: masterTime,
    followerReachedEnd: false,
  };
}
