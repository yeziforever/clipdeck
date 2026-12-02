"use client";

import type { MockComment } from "@/lib/mock/data";

interface TimelineScrubberProps {
  currentTimeSec: number;
  durationSec: number;
  comments: MockComment[];
  activeCommentId: string | null;
  loopInSec?: number | null;
  loopOutSec?: number | null;
  waveformPeaks?: number[];
  showWaveform?: boolean;
  onSeek: (timeSec: number) => void;
  onSelectComment: (comment: MockComment) => void;
}

export function TimelineScrubber({
  currentTimeSec,
  durationSec,
  comments,
  activeCommentId,
  loopInSec = null,
  loopOutSec = null,
  waveformPeaks = [],
  showWaveform = false,
  onSeek,
  onSelectComment,
}: TimelineScrubberProps) {
  const safeDuration = durationSec > 0 ? durationSec : 1;
  const progressPct = Math.min(
    100,
    Math.max(0, (currentTimeSec / safeDuration) * 100)
  );

  const loopInPct =
    loopInSec !== null
      ? Math.min(100, Math.max(0, (loopInSec / safeDuration) * 100))
      : null;
  const loopOutPct =
    loopOutSec !== null
      ? Math.min(100, Math.max(0, (loopOutSec / safeDuration) * 100))
      : null;

  const rootPinnedComments = comments.filter(
    (c) => c.parentId === null && c.timecodeMs !== null
  );

  const handleBarInteraction = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.min(
      1,
      Math.max(0, (e.clientX - rect.left) / rect.width)
    );
    onSeek(frac * safeDuration);
  };

  return (
    <div className="relative px-3 pb-1 pt-3">
      {/* Comment Marker Pins */}
      <div className="pointer-events-none relative h-4">
        {rootPinnedComments.map((comment) => {
          const pct = Math.min(
            100,
            Math.max(0, ((comment.timecodeMs ?? 0) / 1000 / safeDuration) * 100)
          );
          const isActive = comment.id === activeCommentId;
          return (
            <button
              key={comment.id}
              type="button"
              onClick={() => onSelectComment(comment)}
              title={`${comment.authorName}: ${comment.body}`}
              aria-label={`Jump to comment by ${comment.authorName}`}
              style={{ left: `${pct}%` }}
              className={`pointer-events-auto absolute -top-0.5 flex h-4 w-4 -translate-x-1/2 items-center justify-center rounded-full border text-[8px] font-bold transition-transform hover:scale-125 ${
                isActive
                  ? "scale-125 border-text-primary bg-accent text-accent-ink"
                  : comment.isResolved
                    ? "border-border-strong bg-surface text-text-muted"
                    : "border-canvas bg-accent text-accent-ink"
              }`}
            >
              {comment.authorInitials[0]}
            </button>
          );
        })}
      </div>

      {/* Scrub Track + Optional Downsampled Waveform + Loop Range */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="Video timeline"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration * 1000)}
        aria-valuenow={Math.round(currentTimeSec * 1000)}
        onClick={handleBarInteraction}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight")
            onSeek(Math.min(safeDuration, currentTimeSec + 0.1));
          if (e.key === "ArrowLeft") onSeek(Math.max(0, currentTimeSec - 0.1));
        }}
        className={`group relative flex cursor-pointer items-center ${
          showWaveform ? "h-10" : "h-5"
        }`}
      >
        {/* Downsampled Audio Waveform Bars (precomputed peaks — 0 browser OOM) */}
        {showWaveform && waveformPeaks.length > 0 ? (
          <div
            aria-label="Audio waveform"
            className="pointer-events-none absolute inset-x-0 inset-y-1 flex items-center gap-[2px]"
          >
            {waveformPeaks.map((peak, idx) => {
              const barPct = (idx / waveformPeaks.length) * 100;
              const isPlayed = barPct <= progressPct;
              const heightPct = Math.max(12, Math.round(peak * 100));
              return (
                <div
                  key={idx}
                  style={{ height: `${heightPct}%` }}
                  className={`flex-1 rounded-full ${
                    isPlayed ? "bg-accent/70" : "bg-border-strong"
                  }`}
                />
              );
            })}
          </div>
        ) : null}

        {/* Loop In/Out Shaded Range */}
        {loopInPct !== null && loopOutPct !== null && loopOutPct > loopInPct ? (
          <div
            data-testid="loop-range-bar"
            style={{
              left: `${loopInPct}%`,
              width: `${loopOutPct - loopInPct}%`,
            }}
            className="pointer-events-none absolute inset-y-0.5 rounded border-x-2 border-accent bg-accent-soft"
          />
        ) : null}

        {/* Base Track */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover/80">
          <div
            className="h-full bg-accent transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Playhead Knob */}
        <div
          style={{ left: `${progressPct}%` }}
          className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-text-primary bg-accent shadow"
        />
      </div>
    </div>
  );
}
