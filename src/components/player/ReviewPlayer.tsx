"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  AudioWaveform,
  Circle,
  Columns2,
  Maximize2,
  Minimize2,
  MousePointer2,
  Pause,
  Pencil,
  Play,
  Repeat,
  Share2,
  SkipBack,
  SkipForward,
  Square,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { MockAsset, MockComment, ReviewStatus } from "@/lib/mock/data";
import { computeRenderedVideoRect, type VideoRect } from "@/lib/projection";
import {
  ANNOTATION_COLORS,
  type AnnotationColor,
  type AnnotationShape,
} from "@/lib/schemas/annotation";
import {
  formatTimeDisplay,
  frameToSeekTime,
  stepFrame,
  timeToFrame,
  totalFramesForDuration,
  type TimecodeDisplayMode,
} from "@/lib/timecode";
import { StatusPill } from "@/components/grid/StatusPill";
import { usePlayerHotkeys } from "@/components/hooks/usePlayerHotkeys";
import {
  AnnotationCanvas,
  type DrawingTool,
} from "@/components/player/AnnotationCanvas";
import { CommentSidebar } from "@/components/player/CommentSidebar";
import { TimelineScrubber } from "@/components/player/TimelineScrubber";
import { VersionComparePlayer } from "@/components/player/VersionComparePlayer";

interface ReviewPlayerProps {
  asset: MockAsset;
  initialComments: MockComment[];
  guestMode?: boolean;
  guestName?: string;
  backHref?: string;
  onOpenShareModal?: () => void;
  onStatusChange?: (next: ReviewStatus) => Promise<void> | void;
  onPersistComment?: (input: {
    versionId: string;
    body: string;
    parentId: string | null;
    timecodeMs: number | null;
    frameNumber: number | null;
    shapes: AnnotationShape[];
  }) => Promise<MockComment | null>;
  onPersistResolve?: (commentId: string, nextResolved: boolean) => Promise<void> | void;
}

const SPEED_OPTIONS = [0.5, 1, 1.5, 2] as const;
const DEMO_COMMENTS_STORAGE_KEY = "clipdeck_demo_comments_v1";

export function ReviewPlayer({
  asset,
  initialComments,
  guestMode = false,
  guestName,
  backHref,
  onOpenShareModal,
  onStatusChange,
  onPersistComment,
  onPersistResolve,
}: ReviewPlayerProps) {
  const [selectedVersionId, setSelectedVersionId] = useState(
    asset.activeVersionId
  );
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>(
    asset.reviewStatus
  );
  const [comments, setComments] = useState<MockComment[]>(initialComments);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);

  // In demo mode (no DB persistence callback), hydrate & sync comments with localStorage so reloads keep timeline pins
  useEffect(() => {
    if (onPersistComment) return;
    try {
      const raw = window.localStorage.getItem(DEMO_COMMENTS_STORAGE_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as MockComment[];
        if (Array.isArray(stored) && stored.length > 0) {
          setComments(stored);
        }
      }
    } catch {
      // Ignore malformed localStorage
    }
  }, [onPersistComment]);

  const persistDemoComments = useCallback(
    (next: MockComment[]) => {
      if (onPersistComment) return;
      try {
        window.localStorage.setItem(
          DEMO_COMMENTS_STORAGE_KEY,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage quota errors
      }
    },
    [onPersistComment]
  );

  // Playback state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const theatreRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(3);
  const [displayMode, setDisplayMode] = useState<TimecodeDisplayMode>("smpte");
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const [isCompareMode, setIsCompareMode] = useState(false);
  const [loopInSec, setLoopInSec] = useState<number | null>(null);
  const [loopOutSec, setLoopOutSec] = useState<number | null>(null);
  const [isLooping, setIsLooping] = useState(false);
  const [showWaveform, setShowWaveform] = useState(true);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Deterministic lightweight 96-bar preview peaks (zero browser audio decoding OOM)
  const waveformPeaks = Array.from({ length: 96 }, (_, i) => {
    const wave =
      0.35 +
      0.35 * Math.abs(Math.sin(i * 0.37)) +
      0.25 * Math.abs(Math.cos(i * 0.19));
    return Number(Math.min(1, wave).toFixed(2));
  });

  // Video dimensions & aspect-fit rect for SVG overlay
  const [videoDims, setVideoDims] = useState({ width: 360, height: 640 });
  const [videoRect, setVideoRect] = useState<VideoRect>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  });

  // Drawing state
  const [tool, setTool] = useState<DrawingTool>("select");
  const [color, setColor] = useState<AnnotationColor>(ANNOTATION_COLORS[0]);
  const [draftShapes, setDraftShapes] = useState<AnnotationShape[]>([]);

  const version =
    asset.versions.find((v) => v.id === selectedVersionId) ?? asset.versions[0]!;
  const fps = { fpsNum: version.fpsNum, fpsDen: version.fpsDen };
  const totalFrames = totalFramesForDuration(durationSec, fps);
  const currentFrame = timeToFrame(currentTimeSec, fps);

  const versionComments = comments.filter(
    (c) => c.assetVersionId === version.id
  );

  // Recompute aspect-fit rect on container resize or video metadata change
  const recomputeRect = useCallback(() => {
    const container = theatreRef.current;
    if (!container) return;
    const { width, height } = container.getBoundingClientRect();
    setVideoRect(
      computeRenderedVideoRect(width, height, videoDims.width, videoDims.height)
    );
  }, [videoDims.width, videoDims.height]);

  useEffect(() => {
    recomputeRect();
    const container = theatreRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => recomputeRect());
    observer.observe(container);
    return () => observer.disconnect();
  }, [recomputeRect, isPseudoFullscreen]);

  // rVFC frame-accurate mediaTime tracking (with rAF fallback)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    let rAFId = 0;
    let rVFCId = 0;

    type VideoWithRVFC = HTMLVideoElement & {
      requestVideoFrameCallback?: (
        cb: (now: number, metadata: { mediaTime: number }) => void
      ) => number;
      cancelVideoFrameCallback?: (handle: number) => void;
    };
    const v = video as VideoWithRVFC;

    if (typeof v.requestVideoFrameCallback === "function") {
      const tick = (_now: number, meta: { mediaTime: number }) => {
        if (cancelled) return;
        setCurrentTimeSec(meta.mediaTime);
        rVFCId = v.requestVideoFrameCallback!(tick);
      };
      rVFCId = v.requestVideoFrameCallback(tick);
      return () => {
        cancelled = true;
        v.cancelVideoFrameCallback?.(rVFCId);
      };
    }

    const fallbackTick = () => {
      if (cancelled) return;
      if (!video.paused) setCurrentTimeSec(video.currentTime);
      rAFId = window.requestAnimationFrame(fallbackTick);
    };
    rAFId = window.requestAnimationFrame(fallbackTick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rAFId);
    };
  }, [version.id]);

  const handleTogglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      setActiveCommentId(null);
      void video.play();
    } else {
      video.pause();
    }
  }, []);

  const handleSeek = useCallback((timeSec: number) => {
    const video = videoRef.current;
    if (!video) return;
    const clamped = Math.max(0, Math.min(video.duration || durationSec, timeSec));
    video.currentTime = clamped;
    setCurrentTimeSec(clamped);
  }, [durationSec]);

  const handleStepFrame = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video) return;
      video.pause();
      const targetFrame = stepFrame(currentFrame, delta, totalFrames);
      const targetTime = frameToSeekTime(targetFrame, fps);
      video.currentTime = targetTime;
      setCurrentTimeSec(targetTime);
    },
    [currentFrame, totalFrames, fps]
  );

  const handleShuttle = useCallback((direction: -1 | 0 | 1) => {
    const video = videoRef.current;
    if (!video) return;
    if (direction === 0) {
      video.pause();
      return;
    }
    if (direction === 1) {
      const nextRate = video.paused ? 1 : Math.min(2, video.playbackRate + 0.5);
      video.playbackRate = nextRate;
      setPlaybackRate(nextRate);
      void video.play();
    } else {
      video.pause();
      const nextTime = Math.max(0, video.currentTime - 0.5);
      video.currentTime = nextTime;
      setCurrentTimeSec(nextTime);
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    // Use CSS pseudo-fullscreen so custom SVG annotations stay pixel-locked on all browsers (including iOS Safari)
    setIsPseudoFullscreen((prev) => !prev);
  }, []);

  const handleSetLoopIn = useCallback(() => {
    const t = videoRef.current?.currentTime ?? currentTimeSec;
    setLoopInSec(t);
    if (loopOutSec !== null && loopOutSec <= t) {
      setLoopOutSec(Math.min(durationSec, t + 0.5));
    }
    setIsLooping(true);
  }, [currentTimeSec, loopOutSec, durationSec]);

  const handleSetLoopOut = useCallback(() => {
    const t = videoRef.current?.currentTime ?? currentTimeSec;
    if (loopInSec === null) {
      setLoopInSec(0);
    }
    setLoopOutSec(Math.max(t, (loopInSec ?? 0) + 0.1));
    setIsLooping(true);
  }, [currentTimeSec, loopInSec]);

  useEffect(() => {
    if (
      isLooping &&
      loopInSec !== null &&
      loopOutSec !== null &&
      loopOutSec > loopInSec &&
      currentTimeSec >= loopOutSec &&
      videoRef.current &&
      !videoRef.current.paused
    ) {
      videoRef.current.currentTime = loopInSec;
    }
  }, [isLooping, loopInSec, loopOutSec, currentTimeSec]);

  usePlayerHotkeys({
    onTogglePlay: handleTogglePlay,
    onStepFrame: handleStepFrame,
    onShuttle: handleShuttle,
    onToggleMute: handleToggleMute,
    onToggleFullscreen: handleToggleFullscreen,
    onSetLoopIn: handleSetLoopIn,
    onSetLoopOut: handleSetLoopOut,
  });

  const handleSelectComment = (comment: MockComment) => {
    const video = videoRef.current;
    if (video) video.pause();
    setActiveCommentId(comment.id);
    if (comment.timecodeMs !== null) {
      const targetSec =
        comment.frameNumber !== null && !version.isVfr
          ? frameToSeekTime(comment.frameNumber, fps)
          : comment.timecodeMs / 1000;
      handleSeek(targetSec);
    }
  };

  const handleSubmitComment = async (input: {
    body: string;
    parentId: string | null;
    timecodeMs: number | null;
    frameNumber: number | null;
    shapes: AnnotationShape[];
  }) => {
    const authorName = guestMode ? guestName ?? "Guest Reviewer" : "Aagaman Mythos";
    const initials = authorName
      .split(/\s+/)
      .map((p) => p[0] ?? "")
      .join("")
      .slice(0, 2)
      .toUpperCase();

    let savedComment: MockComment | null = null;
    if (onPersistComment) {
      savedComment = await onPersistComment({
        versionId: version.id,
        ...input,
      });
    }

    const newComment: MockComment = savedComment ?? {
      id: `cmt_${Date.now()}`,
      assetVersionId: version.id,
      parentId: input.parentId,
      authorName,
      authorInitials: initials || "U",
      isGuest: guestMode,
      timecodeMs: input.timecodeMs,
      frameNumber: input.frameNumber,
      body: input.body,
      annotationJson:
        input.shapes.length > 0
          ? { version: 1, shapes: input.shapes }
          : null,
      isResolved: false,
      createdAt: "Just now",
    };

    setComments((prev) => {
      const next = [...prev, newComment];
      persistDemoComments(next);
      return next;
    });
    setDraftShapes([]);
    setTool("select");
    if (!input.parentId) {
      setActiveCommentId(newComment.id);
    }
  };

  const handleToggleResolve = (commentId: string) => {
    const target = comments.find((c) => c.id === commentId);
    const nextResolved = !(target?.isResolved ?? false);
    setComments((prev) => {
      const next = prev.map((c) =>
        c.id === commentId ? { ...c, isResolved: nextResolved } : c
      );
      persistDemoComments(next);
      return next;
    });
    void onPersistResolve?.(commentId, nextResolved);
  };

  const activeComment = versionComments.find((c) => c.id === activeCommentId);
  const displayedShapes = activeComment?.annotationJson?.shapes ?? [];

  const cycleDisplayMode = () => {
    setDisplayMode((prev) =>
      prev === "smpte" ? "frames" : prev === "frames" ? "seconds" : "smpte"
    );
  };

  const formattedCurrentTime = formatTimeDisplay({
    timeSec: currentTimeSec,
    fps,
    dropFrame: version.dropFrame,
    isVfr: version.isVfr,
    mode: displayMode,
  });

  const formattedTotalTime = formatTimeDisplay({
    timeSec: durationSec,
    fps,
    dropFrame: version.dropFrame,
    isVfr: version.isVfr,
    mode: displayMode,
  });

  if (isCompareMode && asset.versions.length > 1) {
    return (
      <VersionComparePlayer
        asset={asset}
        onExitCompare={() => setIsCompareMode(false)}
      />
    );
  }

  return (
    <div
      className={
        isPseudoFullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-canvas"
          : "flex h-full min-h-0 flex-col bg-canvas"
      }
    >
      {/* Top Player Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-sidebar px-4">
        <div className="flex min-w-0 items-center gap-3">
          {!guestMode ? (
            <Link
              href={backHref ?? `/projects/${asset.projectId}`}
              aria-label="Back to project grid"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-border-subtle bg-surface text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
          ) : null}

          <h1 className="truncate text-xs font-semibold text-text-primary sm:text-[13px]">
            {asset.title}
          </h1>

          {/* Version Switcher */}
          <select
            aria-label="Select asset version"
            value={version.id}
            onChange={(e) => {
              setSelectedVersionId(e.target.value);
              setActiveCommentId(null);
              setDraftShapes([]);
            }}
            className="rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-text-primary focus:border-accent focus:outline-none"
          >
            {asset.versions.map((v) => (
              <option key={v.id} value={v.id} className="bg-surface">
                v{v.versionNumber}
              </option>
            ))}
          </select>

          {asset.versions.length > 1 ? (
            <button
              type="button"
              onClick={() => setIsCompareMode(true)}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-2.5 text-[11px] font-medium text-text-primary transition-colors hover:bg-surface-hover"
            >
              <Columns2 className="h-3.5 w-3.5 text-accent" />
              Compare
            </button>
          ) : null}

          {version.isVfr ? (
            <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text-secondary">
              VFR
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2.5">
          <StatusPill
            status={reviewStatus}
            readOnly={guestMode}
            onChange={
              guestMode
                ? undefined
                : (next) => {
                    setReviewStatus(next);
                    void onStatusChange?.(next);
                  }
            }
          />
          {!guestMode && onOpenShareModal ? (
            <button
              type="button"
              onClick={onOpenShareModal}
              className="inline-flex h-7 items-center gap-1.5 rounded-md bg-cta px-2.5 text-xs font-semibold text-cta-ink hover:bg-cta-hover"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share
            </button>
          ) : null}
        </div>
      </header>

      {/* Main Split: Theatre + Comment Sidebar */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* Left/Center Video Theatre */}
        <section className="flex min-h-[420px] shrink-0 flex-col bg-canvas lg:min-h-0 lg:flex-1 lg:shrink">
          {/* Canvas Area */}
          <div
            ref={theatreRef}
            className="relative flex min-h-[320px] flex-1 items-center justify-center overflow-hidden bg-media"
          >
            {mediaError ? (
              <div role="alert" className="rounded-lg bg-danger-bg px-4 py-3 text-xs text-danger-fg">
                {mediaError}
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  src={version.videoUrl}
                  poster={version.posterUrl}
                  playsInline
                  preload="metadata"
                  onClick={tool === "select" ? handleTogglePlay : undefined}
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    setDurationSec(el.duration || version.durationMs / 1000);
                    setVideoDims({
                      width: el.videoWidth || version.width,
                      height: el.videoHeight || version.height,
                    });
                    setMediaError(null);
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onError={() =>
                    setMediaError("Video failed to load. Check fixture or signed URL.")
                  }
                  className="h-full w-full object-contain"
                />

                <AnnotationCanvas
                  videoRect={videoRect}
                  videoWidth={videoDims.width}
                  videoHeight={videoDims.height}
                  tool={tool}
                  color={color}
                  draftShapes={draftShapes}
                  displayedShapes={displayedShapes}
                  onStartDrawing={() => videoRef.current?.pause()}
                  onAddShape={(shape) =>
                    setDraftShapes((prev) => [...prev, shape])
                  }
                />
              </>
            )}
          </div>

          {/* Timeline Scrubber */}
          <div className="border-t border-border-subtle bg-sidebar">
            <TimelineScrubber
              currentTimeSec={currentTimeSec}
              durationSec={durationSec}
              comments={versionComments}
              activeCommentId={activeCommentId}
              loopInSec={loopInSec}
              loopOutSec={loopOutSec}
              waveformPeaks={waveformPeaks}
              showWaveform={showWaveform}
              onSeek={handleSeek}
              onSelectComment={handleSelectComment}
            />

            {/* Transport & Annotation Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 pt-1">
              {/* Left: Transport Controls */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-surface text-text-primary hover:bg-surface-hover"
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
                  title="Previous frame (←)"
                  aria-label="Step back 1 frame"
                  className="flex h-8 items-center gap-0.5 rounded-md bg-surface px-2 font-mono text-[11px] text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                  -1f
                </button>

                <button
                  type="button"
                  onClick={() => handleStepFrame(1)}
                  title="Next frame (→)"
                  aria-label="Step forward 1 frame"
                  className="flex h-8 items-center gap-0.5 rounded-md bg-surface px-2 font-mono text-[11px] text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                >
                  +1f
                  <SkipForward className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={cycleDisplayMode}
                  title="Click to toggle SMPTE / Frames / Seconds"
                  className="ml-1 rounded-md bg-surface px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-text-primary hover:bg-surface-hover"
                >
                  {formattedCurrentTime}{" "}
                  <span className="text-text-muted">/ {formattedTotalTime}</span>
                </button>
              </div>

              {/* Center: Annotation Tools */}
              <div
                role="toolbar"
                aria-label="Annotation tools"
                className="flex items-center gap-1 rounded-md border border-border-subtle bg-surface p-1"
              >
                {(
                  [
                    { id: "select", icon: MousePointer2, label: "Pointer" },
                    { id: "freehand", icon: Pencil, label: "Freehand" },
                    { id: "arrow", icon: ArrowUpRight, label: "Arrow" },
                    { id: "rect", icon: Square, label: "Rectangle" },
                    { id: "ellipse", icon: Circle, label: "Ellipse" },
                  ] as const
                ).map(({ id, icon: Icon, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTool(id)}
                    title={label}
                    aria-label={label}
                    aria-pressed={tool === id}
                    className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                      tool === id
                        ? "bg-accent text-accent-ink"
                        : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}

                <div className="mx-1 h-4 w-px bg-border-subtle" />

                {ANNOTATION_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    aria-label={`Color ${swatch}`}
                    aria-pressed={color === swatch}
                    style={{ backgroundColor: swatch }}
                    className={`h-4 w-4 rounded-full transition-transform ${
                      color === swatch
                        ? "scale-110 ring-2 ring-text-primary ring-offset-1 ring-offset-surface"
                        : "opacity-75 hover:opacity-100"
                    }`}
                  />
                ))}

                {draftShapes.length > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setDraftShapes((prev) => prev.slice(0, -1))
                    }
                    title="Undo last shape"
                    aria-label="Undo last shape"
                    className="ml-1 flex h-6 w-6 items-center justify-center rounded text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              {/* Right: Loop In/Out, Waveform, Speed, Mute, Fullscreen */}
              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-0.5 rounded-md border border-border-subtle bg-surface p-0.5 font-mono text-[10px]">
                  <button
                    type="button"
                    onClick={handleSetLoopIn}
                    title="Set Loop In (I)"
                    aria-label="Set loop in point"
                    className={`rounded px-1.5 py-1 transition-colors ${
                      loopInSec !== null
                        ? "bg-accent-soft text-accent"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    In
                  </button>
                  <button
                    type="button"
                    onClick={handleSetLoopOut}
                    title="Set Loop Out (O)"
                    aria-label="Set loop out point"
                    className={`rounded px-1.5 py-1 transition-colors ${
                      loopOutSec !== null
                        ? "bg-accent-soft text-accent"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    Out
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsLooping((prev) => !prev)}
                    title="Toggle Loop Range"
                    aria-label="Toggle loop range"
                    aria-pressed={isLooping}
                    className={`rounded p-1 transition-colors ${
                      isLooping
                        ? "bg-accent text-accent-ink"
                        : "text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    <Repeat className="h-3 w-3" />
                  </button>
                  {loopInSec !== null || loopOutSec !== null ? (
                    <button
                      type="button"
                      onClick={() => {
                        setLoopInSec(null);
                        setLoopOutSec(null);
                        setIsLooping(false);
                      }}
                      title="Clear Loop Range"
                      aria-label="Clear loop range"
                      className="rounded p-1 text-text-muted hover:text-text-primary"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => setShowWaveform((prev) => !prev)}
                  title="Toggle audio waveform"
                  aria-label="Toggle audio waveform"
                  aria-pressed={showWaveform}
                  className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                    showWaveform
                      ? "bg-accent-soft text-accent"
                      : "bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                  }`}
                >
                  <AudioWaveform className="h-4 w-4" />
                </button>

                <select
                  aria-label="Playback speed"
                  value={playbackRate}
                  onChange={(e) => {
                    const rate = Number(e.target.value);
                    setPlaybackRate(rate);
                    if (videoRef.current) videoRef.current.playbackRate = rate;
                  }}
                  className="h-8 rounded-md bg-surface px-2 font-mono text-[11px] text-text-primary focus:outline-none"
                >
                  {SPEED_OPTIONS.map((r) => (
                    <option key={r} value={r} className="bg-surface">
                      {r}×
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={isMuted ? "Unmute" : "Mute"}
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                >
                  {isMuted ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  aria-label={
                    isPseudoFullscreen ? "Exit fullscreen" : "Enter fullscreen"
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                >
                  {isPseudoFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Comments Sidebar */}
        <CommentSidebar
          assetTitle={asset.title}
          comments={versionComments}
          activeCommentId={activeCommentId}
          currentTimeSec={currentTimeSec}
          currentFrame={currentFrame}
          fps={fps}
          dropFrame={version.dropFrame}
          isVfr={version.isVfr}
          displayMode={displayMode}
          draftShapes={draftShapes}
          guestMode={guestMode}
          guestName={guestName}
          onSelectComment={handleSelectComment}
          onSubmitComment={handleSubmitComment}
          onToggleResolve={handleToggleResolve}
          onClearDraftShapes={() => setDraftShapes([])}
        />
      </div>
    </div>
  );
}
