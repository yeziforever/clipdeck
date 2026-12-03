"use client";

import { useEffect, useRef, useState } from "react";
import { Globe } from "lucide-react";
import type { MockComment } from "@/lib/mock/data";
import {
  formatTimeDisplay,
  type RationalFps,
  type TimecodeDisplayMode,
} from "@/lib/timecode";

interface TimelineScrubberProps {
  currentTimeSec: number;
  durationSec: number;
  comments: MockComment[];
  activeCommentId: string | null;
  fps?: RationalFps;
  dropFrame?: boolean;
  isVfr?: boolean;
  displayMode?: TimecodeDisplayMode;
  showPins?: boolean;
  loopInSec?: number | null;
  loopOutSec?: number | null;
  waveformPeaks?: number[];
  showWaveform?: boolean;
  spriteUrl?: string | null;
  videoUrl?: string | null;
  videoWidth?: number;
  videoHeight?: number;
  onSeek: (timeSec: number) => void;
  onSelectComment: (comment: MockComment) => void;
}

const SPRITE_COLS = 10;
const DEFAULT_SPRITE_ROWS = 6;

export function TimelineScrubber({
  currentTimeSec,
  durationSec,
  comments,
  activeCommentId,
  fps = { fpsNum: 30, fpsDen: 1 },
  dropFrame = false,
  isVfr = false,
  displayMode = "smpte",
  showPins = true,
  loopInSec = null,
  loopOutSec = null,
  waveformPeaks = [],
  showWaveform = false,
  spriteUrl = null,
  videoUrl = null,
  videoWidth = 16,
  videoHeight = 9,
  onSeek,
  onSelectComment,
}: TimelineScrubberProps) {
  const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);
  const [scrubHoverPct, setScrubHoverPct] = useState<number | null>(null);
  const [spriteReady, setSpriteReady] = useState(false);
  const [spriteRows, setSpriteRows] = useState(DEFAULT_SPRITE_ROWS);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const lastPreviewSeekRef = useRef(0);
  const closeTimerRef = useRef<number | null>(null);

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openPinPopover = (id: string) => {
    cancelClose();
    setHoveredPinId(id);
  };

  const scheduleClosePopover = () => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      setHoveredPinId(null);
      closeTimerRef.current = null;
    }, 220);
  };

  useEffect(() => {
    return () => cancelClose();
  }, []);

  // Preload sprite sheet dimensions on first hover so 10×N tiles align 1:1
  useEffect(() => {
    if (!spriteUrl) {
      setSpriteReady(false);
      return;
    }
    let cancelled = false;
    const img = new window.Image();
    img.onload = () => {
      if (cancelled) return;
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        const aspect = (videoWidth || 16) / (videoHeight || 9);
        const inferredRows = Math.round(
          (img.naturalHeight / img.naturalWidth) * SPRITE_COLS * aspect
        );
        if (inferredRows >= 1 && inferredRows <= 12) {
          setSpriteRows(inferredRows);
        }
      }
      setSpriteReady(true);
    };
    img.onerror = () => {
      if (!cancelled) setSpriteReady(false);
    };
    img.src = spriteUrl;
    return () => {
      cancelled = true;
    };
  }, [spriteUrl, videoWidth, videoHeight]);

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

  const rootPinnedComments = comments
    .filter((c) => c.parentId === null && c.timecodeMs !== null)
    .sort((a, b) => (a.timecodeMs ?? 0) - (b.timecodeMs ?? 0));

  const hoveredIndex = hoveredPinId
    ? rootPinnedComments.findIndex((c) => c.id === hoveredPinId)
    : -1;
  const hoveredComment =
    hoveredIndex >= 0 ? rootPinnedComments[hoveredIndex] : null;
  const hoveredPct = hoveredComment
    ? Math.min(
        99,
        Math.max(
          1,
          ((hoveredComment.timecodeMs ?? 0) / 1000 / safeDuration) * 100
        )
      )
    : 0;

  const handleBarInteraction = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.min(
      1,
      Math.max(0, (e.clientX - rect.left) / rect.width)
    );
    onSeek(frac * safeDuration);
  };

  const handleTrackMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.min(
      1,
      Math.max(0, (e.clientX - rect.left) / rect.width)
    );
    setScrubHoverPct(frac * 100);

    // Fallback live-video scrub preview when sprite sheet isn't generated yet
    if (!spriteReady && videoUrl) {
      const vid = previewVideoRef.current;
      const now = performance.now();
      if (vid && now - lastPreviewSeekRef.current >= 80) {
        const target = Math.min(
          Math.max(0, safeDuration - 0.05),
          frac * safeDuration
        );
        lastPreviewSeekRef.current = now;
        try {
          vid.currentTime = target;
        } catch {
          // Ignore seek before metadata
        }
      }
    }
  };

  const isPortrait = (videoHeight || 9) > (videoWidth || 16);
  const previewW = isPortrait ? 92 : 168;
  const previewH = isPortrait
    ? Math.round((previewW * (videoHeight || 16)) / (videoWidth || 9))
    : Math.round((previewW * (videoHeight || 9)) / (videoWidth || 16));
  const clampedPreviewH = Math.min(176, Math.max(72, previewH));

  const hoverTimeSec =
    scrubHoverPct !== null ? (scrubHoverPct / 100) * safeDuration : 0;
  const totalSpriteFrames = SPRITE_COLS * spriteRows;
  const hoverFrameIdx =
    scrubHoverPct !== null
      ? Math.min(
          totalSpriteFrames - 1,
          Math.max(0, Math.floor((scrubHoverPct / 100) * totalSpriteFrames))
        )
      : 0;
  const spriteCol = hoverFrameIdx % SPRITE_COLS;
  const spriteRow = Math.floor(hoverFrameIdx / SPRITE_COLS);
  const spriteBgX = `${(spriteCol / (SPRITE_COLS - 1)) * 100}%`;
  const spriteBgY =
    spriteRows > 1 ? `${(spriteRow / (spriteRows - 1)) * 100}%` : "0%";

  return (
    <div className="relative px-3 pt-1">
      {/* Frame.io / YouTube Style Floating Hover Thumbnail + Timecode Preview */}
      {scrubHoverPct !== null && !hoveredComment ? (
        <div
          aria-hidden="true"
          style={{
            left: `clamp(${Math.ceil(previewW / 2) + 12}px, ${scrubHoverPct}%, calc(100% - ${Math.ceil(previewW / 2) + 12}px))`,
          }}
          className="pointer-events-none absolute bottom-full z-30 mb-2.5 flex -translate-x-1/2 flex-col items-center gap-1.5"
        >
          {(spriteReady && spriteUrl) || videoUrl ? (
            <div
              style={{ width: previewW, height: clampedPreviewH }}
              className="overflow-hidden rounded-lg border border-border-strong bg-canvas shadow-2xl shadow-black/75"
            >
              {spriteReady && spriteUrl ? (
                <div
                  className="h-full w-full"
                  style={{
                    backgroundImage: `url(${spriteUrl})`,
                    backgroundSize: `${SPRITE_COLS * 100}% ${spriteRows * 100}%`,
                    backgroundPosition: `${spriteBgX} ${spriteBgY}`,
                    backgroundRepeat: "no-repeat",
                  }}
                />
              ) : videoUrl ? (
                <video
                  ref={previewVideoRef}
                  src={videoUrl}
                  preload="metadata"
                  muted
                  playsInline
                  className="h-full w-full object-contain"
                />
              ) : null}
            </div>
          ) : null}
          <span className="rounded-md bg-canvas/95 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-text-primary shadow-lg ring-1 ring-border-strong">
            {formatTimeDisplay({
              timeSec: hoverTimeSec,
              fps,
              dropFrame,
              isVfr,
              mode: displayMode,
            })}
          </span>
        </div>
      ) : null}
      {/* Clickable Hover Comment Preview Card Popover (Frame.io 1:1) */}
      {showPins && hoveredComment ? (
        <button
          type="button"
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClosePopover}
          onClick={() => {
            onSelectComment(hoveredComment);
            setHoveredPinId(null);
          }}
          style={{
            left: `clamp(160px, ${hoveredPct}%, calc(100% - 160px))`,
          }}
          className="animate-menu-in absolute bottom-full z-30 mb-2 w-[310px] -translate-x-1/2 cursor-pointer rounded-xl border border-border-strong bg-surface p-3.5 text-left shadow-2xl transition-colors hover:border-accent"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cta text-[10px] font-bold text-cta-ink">
                {hoveredComment.authorInitials}
              </span>
              <span className="truncate text-xs font-semibold text-text-primary">
                {hoveredComment.authorName}
              </span>
              <span className="shrink-0 text-[11px] text-text-muted">
                {hoveredComment.createdAt}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1 text-text-muted">
              <span className="text-[11px] tabular-nums">
                #{hoveredIndex + 1}
              </span>
              <Globe className="h-3 w-3 opacity-80" />
            </div>
          </div>

          <p className="mt-2 line-clamp-5 whitespace-pre-wrap pl-8 text-xs leading-relaxed text-text-primary">
            <span className="mr-1.5 inline-block rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-accent">
              {formatTimeDisplay({
                timeSec: (hoveredComment.timecodeMs ?? 0) / 1000,
                fps,
                dropFrame,
                isVfr,
                mode: displayMode,
              })}
            </span>
            {hoveredComment.body}
          </p>
        </button>
      ) : null}

      {/* Razor-Clean Scrub Track Flush at Top Edge */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="Video timeline"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration * 1000)}
        aria-valuenow={Math.round(currentTimeSec * 1000)}
        onClick={handleBarInteraction}
        onMouseMove={handleTrackMouseMove}
        onMouseLeave={() => setScrubHoverPct(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight")
            onSeek(Math.min(safeDuration, currentTimeSec + 0.1));
          if (e.key === "ArrowLeft") onSeek(Math.max(0, currentTimeSec - 0.1));
        }}
        className={`group relative flex cursor-pointer items-center focus:outline-none ${
          showWaveform ? "h-9" : "h-3"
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

        {/* Flush Thin Progress Track */}
        <div className="relative h-[3px] w-full overflow-hidden rounded-full bg-border-strong/60 transition-[height] duration-150 group-hover:h-1.5">
          <div
            className="progress-gradient h-full transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
          {scrubHoverPct !== null ? (
            <div
              aria-hidden="true"
              style={{ left: `${scrubHoverPct}%` }}
              className="pointer-events-none absolute inset-y-0 w-[2px] -translate-x-1/2 bg-text-primary/85"
            />
          ) : null}
        </div>

        {/* Playhead Dot */}
        <div
          style={{ left: `${progressPct}%` }}
          className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-text-primary shadow-md transition-transform duration-150 group-hover:scale-125"
        />
      </div>

      {/* Comment Avatar Pins Rail Directly Below Track (Frame.io 1:1) */}
      {showPins ? (
        <div className="pointer-events-none relative mt-1 h-5">
          {rootPinnedComments.map((comment) => {
            const pct = Math.min(
              99,
              Math.max(
                1,
                ((comment.timecodeMs ?? 0) / 1000 / safeDuration) * 100
              )
            );
            const isActive =
              comment.id === activeCommentId || comment.id === hoveredPinId;
            return (
              <button
                key={comment.id}
                type="button"
                onClick={() => onSelectComment(comment)}
                onMouseEnter={() => openPinPopover(comment.id)}
                onMouseLeave={scheduleClosePopover}
                aria-label={`Jump to comment by ${comment.authorName}`}
                style={{ left: `${pct}%` }}
                className={`pointer-events-auto absolute top-0 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border text-[9px] font-bold shadow-sm transition-transform duration-150 hover:z-20 hover:scale-125 ${
                  isActive
                    ? "z-10 scale-115 border-text-primary bg-cta text-cta-ink ring-2 ring-accent/50"
                    : comment.isResolved
                      ? "border-border-strong bg-surface text-text-muted"
                      : "border-canvas bg-cta text-cta-ink"
                }`}
              >
                {comment.authorInitials.slice(0, 2)}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
