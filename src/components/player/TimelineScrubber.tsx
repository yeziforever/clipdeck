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
    <div className="relative px-4 pt-2">
      {/* Floating Comment Avatar Pins Rail */}
      {rootPinnedComments.length > 0 ? (
        <div className="pointer-events-none relative mb-1 h-5">
          {rootPinnedComments.map((comment) => {
            const pct = Math.min(
              100,
              Math.max(
                0,
                ((comment.timecodeMs ?? 0) / 1000 / safeDuration) * 100
              )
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
                className={`pointer-events-auto absolute top-0 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border text-[9px] font-bold shadow-sm transition-transform duration-150 hover:z-20 hover:scale-125 ${
                  isActive
                    ? "z-10 scale-115 border-text-primary bg-cta text-cta-ink ring-2 ring-accent/50"
                    : comment.isResolved
                      ? "border-border-strong bg-surface text-text-muted"
                      : "border-canvas bg-accent text-accent-ink"
                }`}
              >
                {comment.authorInitials.slice(0, 2)}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Sleek Scrub Track + Optional Slim Waveform + Loop Range */}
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
        className={`group relative flex cursor-pointer items-center focus:outline-none ${
          showWaveform ? "h-9" : "h-4"
        }`}
      >
        {/* Optional Slim Audio Waveform Bars */}
        {showWaveform && waveformPeaks.length > 0 ? (
          <div
            aria-label="Audio waveform"
            className="pointer-events-none absolute inset-x-0 inset-y-1 flex items-center gap-[2px]"
          >
            {waveformPeaks.map((peak, idx) => {
              const barPct = (idx / waveformPeaks.length) * 100;
              const isPlayed = barPct <= progressPct;
              const heightPct = Math.max(14, Math.round(peak * 100));
              return (
                <div
                  key={idx}
                  style={{ height: `${heightPct}%` }}
                  className={`flex-1 rounded-xs transition-colors ${
                    isPlayed ? "bg-accent/75" : "bg-border-strong/55"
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
            className="pointer-events-none absolute inset-y-0.5 rounded-xs border-x-2 border-accent bg-accent-soft"
          />
        ) : null}

        {/* Razor-Clean Base Track */}
        <div className="h-1 w-full overflow-hidden rounded-full bg-border-strong/70 transition-[height] duration-150 group-hover:h-1.5">
          <div
            className="h-full bg-accent transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Sleek Playhead Dot */}
        <div
          style={{ left: `${progressPct}%` }}
          className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-text-primary bg-accent shadow-md transition-transform duration-150 group-hover:scale-125"
        />
      </div>
    </div>
  );
}
