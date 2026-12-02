"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Columns2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { MockAsset } from "@/lib/mock/data";
import { computeFollowerSync } from "@/lib/player/compare-sync";
import {
  formatTimeDisplay,
  frameToSeekTime,
  stepFrame,
  timeToFrame,
  totalFramesForDuration,
} from "@/lib/timecode";

interface VersionComparePlayerProps {
  asset: MockAsset;
  onExitCompare: () => void;
}

export function VersionComparePlayer({
  asset,
  onExitCompare,
}: VersionComparePlayerProps) {
  const defaultRight = asset.versions[0]!;
  const defaultLeft = asset.versions[1] ?? asset.versions[0]!;

  const [leftVersionId, setLeftVersionId] = useState(defaultLeft.id);
  const [rightVersionId, setRightVersionId] = useState(defaultRight.id);
  const [mode, setMode] = useState<"side-by-side" | "wipe">("side-by-side");
  const [wipePct, setWipePct] = useState(50);
  const [audioSource, setAudioSource] = useState<"left" | "right" | "muted">(
    "right"
  );

  const leftVideoRef = useRef<HTMLVideoElement | null>(null);
  const rightVideoRef = useRef<HTMLVideoElement | null>(null);
  const wipeContainerRef = useRef<HTMLDivElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(3);
  const [isDraggingWipe, setIsDraggingWipe] = useState(false);

  const leftVersion =
    asset.versions.find((v) => v.id === leftVersionId) ?? defaultLeft;
  const rightVersion =
    asset.versions.find((v) => v.id === rightVersionId) ?? defaultRight;

  const fps = { fpsNum: rightVersion.fpsNum, fpsDen: rightVersion.fpsDen };
  const totalFrames = totalFramesForDuration(durationSec, fps);
  const currentFrame = timeToFrame(currentTimeSec, fps);

  // Enforce single-audio-source rule (never double audio)
  useEffect(() => {
    if (leftVideoRef.current) {
      leftVideoRef.current.muted = audioSource !== "left";
    }
    if (rightVideoRef.current) {
      rightVideoRef.current.muted = audioSource !== "right";
    }
  }, [audioSource, leftVersionId, rightVersionId, mode]);

  // Synchronized master/follower drift-correction loop
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const master = rightVideoRef.current;
      const follower = leftVideoRef.current;
      if (master) {
        setCurrentTimeSec(master.currentTime);
        if (follower && !master.paused) {
          const decision = computeFollowerSync({
            masterTimeSec: master.currentTime,
            followerTimeSec: follower.currentTime,
            followerDurationSec: follower.duration || durationSec,
          });
          if (decision.shouldSeekFollower) {
            follower.currentTime = decision.targetFollowerTimeSec;
          }
          if (decision.followerReachedEnd && !follower.paused) {
            follower.pause();
          } else if (!decision.followerReachedEnd && follower.paused) {
            void follower.play().catch(() => {});
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [durationSec]);

  const handleTogglePlay = useCallback(() => {
    const left = leftVideoRef.current;
    const right = rightVideoRef.current;
    if (!right || !left) return;

    if (right.paused) {
      left.currentTime = Math.min(
        right.currentTime,
        left.duration || right.currentTime
      );
      void right.play();
      void left.play().catch(() => {});
      setIsPlaying(true);
    } else {
      right.pause();
      left.pause();
      setIsPlaying(false);
    }
  }, []);

  const handleSeek = useCallback(
    (timeSec: number) => {
      const left = leftVideoRef.current;
      const right = rightVideoRef.current;
      const clamped = Math.max(0, Math.min(durationSec, timeSec));
      if (right) right.currentTime = clamped;
      if (left) {
        left.currentTime = Math.min(clamped, left.duration || clamped);
      }
      setCurrentTimeSec(clamped);
    },
    [durationSec]
  );

  const handleStepFrame = useCallback(
    (delta: number) => {
      leftVideoRef.current?.pause();
      rightVideoRef.current?.pause();
      setIsPlaying(false);
      const nextFrame = stepFrame(currentFrame, delta, totalFrames);
      handleSeek(frameToSeekTime(nextFrame, fps));
    },
    [currentFrame, totalFrames, fps, handleSeek]
  );

  const updateWipeFromClientX = (clientX: number) => {
    const box = wipeContainerRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return;
    const pct = Math.max(0, Math.min(100, ((clientX - box.left) / box.width) * 100));
    setWipePct(Number(pct.toFixed(1)));
  };

  const formattedTime = formatTimeDisplay({
    timeSec: currentTimeSec,
    fps,
    dropFrame: rightVersion.dropFrame,
    isVfr: rightVersion.isVfr,
    mode: "smpte",
  });
  const formattedTotal = formatTimeDisplay({
    timeSec: durationSec,
    fps,
    dropFrame: rightVersion.dropFrame,
    isVfr: rightVersion.isVfr,
    mode: "smpte",
  });

  return (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      {/* Compare Header */}
      <header className="flex h-12 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-sidebar px-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExitCompare}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 text-xs font-medium text-text-primary hover:bg-surface-hover"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Exit Compare
          </button>
          <span className="truncate text-xs font-semibold text-text-primary">
            {asset.title}
          </span>
        </div>

        {/* View Mode Switcher */}
        <div
          role="tablist"
          aria-label="Compare layout mode"
          className="flex items-center gap-1 rounded-md bg-surface p-1 text-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "side-by-side"}
            onClick={() => setMode("side-by-side")}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors ${
              mode === "side-by-side"
                ? "bg-cta text-cta-ink"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            Side-by-Side
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "wipe"}
            onClick={() => setMode("wipe")}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors ${
              mode === "wipe"
                ? "bg-cta text-cta-ink"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Wipe
          </button>
        </div>

        {/* Version Pickers */}
        <div className="flex items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 text-text-secondary">
            <span>Left</span>
            <select
              aria-label="Left comparison version"
              value={leftVersion.id}
              onChange={(e) => setLeftVersionId(e.target.value)}
              className="rounded border border-border-subtle bg-surface px-2 py-1 font-mono text-xs text-text-primary"
            >
              {asset.versions.map((v) => (
                <option key={v.id} value={v.id} className="bg-surface">
                  v{v.versionNumber}
                </option>
              ))}
            </select>
          </label>
          <span className="text-text-muted">vs</span>
          <label className="flex items-center gap-1.5 text-text-secondary">
            <span>Right</span>
            <select
              aria-label="Right comparison version"
              value={rightVersion.id}
              onChange={(e) => setRightVersionId(e.target.value)}
              className="rounded border border-border-subtle bg-surface px-2 py-1 font-mono text-xs text-text-primary"
            >
              {asset.versions.map((v) => (
                <option key={v.id} value={v.id} className="bg-surface">
                  v{v.versionNumber}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {/* Dual Video Stage */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden bg-media p-3">
        {mode === "side-by-side" ? (
          <div className="grid h-full w-full grid-cols-1 gap-3 md:grid-cols-2">
            {/* Left Pane */}
            <div className="relative flex min-h-0 items-center justify-center overflow-hidden rounded-lg border border-border-subtle bg-canvas">
              <span className="pointer-events-none absolute left-3 top-3 z-10 rounded bg-canvas/85 px-2 py-0.5 font-mono text-xs font-semibold text-text-primary">
                v{leftVersion.versionNumber}
              </span>
              <video
                ref={leftVideoRef}
                src={leftVersion.videoUrl}
                poster={leftVersion.posterUrl || undefined}
                playsInline
                preload="metadata"
                className="h-full w-full object-contain"
              />
            </div>

            {/* Right Pane (Master) */}
            <div className="relative flex min-h-0 items-center justify-center overflow-hidden rounded-lg border border-accent/60 bg-canvas">
              <span className="pointer-events-none absolute left-3 top-3 z-10 rounded bg-cta px-2 py-0.5 font-mono text-xs font-semibold text-cta-ink">
                v{rightVersion.versionNumber}
              </span>
              <video
                ref={rightVideoRef}
                src={rightVersion.videoUrl}
                poster={rightVersion.posterUrl || undefined}
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  setDurationSec(
                    e.currentTarget.duration || rightVersion.durationMs / 1000
                  );
                }}
                onEnded={() => {
                  leftVideoRef.current?.pause();
                  setIsPlaying(false);
                }}
                className="h-full w-full object-contain"
              />
            </div>
          </div>
        ) : (
          /* Wipe / Overlay Mode */
          <div
            ref={wipeContainerRef}
            onPointerMove={(e) => {
              if (isDraggingWipe) updateWipeFromClientX(e.clientX);
            }}
            onPointerUp={() => setIsDraggingWipe(false)}
            onPointerLeave={() => setIsDraggingWipe(false)}
            className="relative flex h-full w-full select-none items-center justify-center overflow-hidden rounded-lg border border-border-subtle bg-canvas"
          >
            {/* Base layer: Right version */}
            <video
              ref={rightVideoRef}
              src={rightVersion.videoUrl}
              poster={rightVersion.posterUrl || undefined}
              playsInline
              preload="metadata"
              onLoadedMetadata={(e) => {
                setDurationSec(
                  e.currentTarget.duration || rightVersion.durationMs / 1000
                );
              }}
              onEnded={() => {
                leftVideoRef.current?.pause();
                setIsPlaying(false);
              }}
              className="absolute inset-0 h-full w-full object-contain"
            />

            {/* Clipped top layer: Left version */}
            <video
              ref={leftVideoRef}
              src={leftVersion.videoUrl}
              poster={leftVersion.posterUrl || undefined}
              playsInline
              preload="metadata"
              style={{ clipPath: `inset(0 ${100 - wipePct}% 0 0)` }}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />

            <span className="pointer-events-none absolute left-3 top-3 z-10 rounded bg-canvas/85 px-2 py-0.5 font-mono text-xs font-semibold text-text-primary">
              v{leftVersion.versionNumber}
            </span>
            <span className="pointer-events-none absolute right-3 top-3 z-10 rounded bg-cta px-2 py-0.5 font-mono text-xs font-semibold text-cta-ink">
              v{rightVersion.versionNumber}
            </span>

            {/* Draggable Wipe Handle */}
            <div
              role="slider"
              tabIndex={0}
              aria-label="Version wipe slider"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(wipePct)}
              onPointerDown={(e) => {
                setIsDraggingWipe(true);
                updateWipeFromClientX(e.clientX);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") setWipePct((p) => Math.max(0, p - 5));
                if (e.key === "ArrowRight") setWipePct((p) => Math.min(100, p + 5));
              }}
              style={{ left: `${wipePct}%` }}
              className="absolute inset-y-0 z-20 flex w-1 -translate-x-1/2 cursor-ew-resize items-center justify-center bg-accent"
            >
              <div className="flex h-8 w-5 items-center justify-center rounded-full border border-border-strong bg-sidebar text-[10px] font-bold text-text-primary shadow-lg">
                ⇆
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Synchronized Transport Bar */}
      <footer className="shrink-0 border-t border-border-subtle bg-sidebar px-4 py-3">
        {/* Scrub Bar */}
        <input
          type="range"
          min={0}
          max={durationSec || 3}
          step={0.01}
          value={currentTimeSec}
          aria-label="Synchronized compare timeline"
          onChange={(e) => handleSeek(Number(e.target.value))}
          className="mb-2.5 h-1.5 w-full cursor-pointer accent-accent"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? "Pause both versions" : "Play both versions"}
              className="flex h-8 w-8 items-center justify-center rounded-md bg-cta text-cta-ink hover:bg-cta-hover"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleStepFrame(-1)}
              aria-label="Step both back 1 frame"
              className="flex h-8 items-center gap-0.5 rounded-md bg-surface px-2 font-mono text-xs text-text-secondary hover:bg-surface-hover hover:text-text-primary"
            >
              <SkipBack className="h-3.5 w-3.5" />
              -1f
            </button>

            <button
              type="button"
              onClick={() => handleStepFrame(1)}
              aria-label="Step both forward 1 frame"
              className="flex h-8 items-center gap-0.5 rounded-md bg-surface px-2 font-mono text-xs text-text-secondary hover:bg-surface-hover hover:text-text-primary"
            >
              +1f
              <SkipForward className="h-3.5 w-3.5" />
            </button>

            <span className="ml-2 rounded-md bg-surface px-2.5 py-1.5 font-mono text-xs tabular-nums text-text-primary">
              {formattedTime}{" "}
              <span className="text-text-muted">/ {formattedTotal}</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-text-secondary">Audio:</span>
            {(["left", "right", "muted"] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setAudioSource(src)}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 capitalize transition-colors ${
                  audioSource === src
                    ? "bg-accent-soft font-medium text-accent"
                    : "bg-surface text-text-secondary hover:text-text-primary"
                }`}
              >
                {src === "muted" ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
                {src}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
