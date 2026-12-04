"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ArrowLeft,
  ArrowUpRight,
  AudioWaveform,
  Check,
  ChevronDown,
  Circle,
  Columns2,
  Frame,
  Image as ImageIcon,
  MapPin,
  Maximize2,
  Minimize2,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Pencil,
  PenTool,
  Play,
  Repeat,
  Scan,
  Settings,
  Share2,
  SkipBack,
  SkipForward,
  Square,
  Undo2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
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
import { GlobalIconRail } from "@/components/shell/GlobalIconRail";

interface ReviewPlayerProps {
  asset: MockAsset;
  initialComments: MockComment[];
  guestMode?: boolean;
  guestName?: string;
  allowComments?: boolean;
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
  allowComments = true,
  backHref,
  onOpenShareModal,
  onStatusChange,
  onPersistComment,
  onPersistResolve,
}: ReviewPlayerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const workspaceIdParam = searchParams.get("workspaceId");
  const [selectedVersionId, setSelectedVersionId] = useState(
    asset.activeVersionId
  );
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>(
    asset.reviewStatus
  );
  const [comments, setComments] = useState<MockComment[]>(initialComments);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const showCommentsUi = !guestMode || allowComments;
  const [sidebarOpen, setSidebarOpen] = useState(showCommentsUi);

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
  const [volume, setVolume] = useState(1);
  const [qualityMode, setQualityMode] = useState<
    "auto" | "original" | "720p" | "540p"
  >("auto");
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(3);
  const [displayMode, setDisplayMode] = useState<TimecodeDisplayMode>("smpte");
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const [isCompareMode, setIsCompareMode] = useState(false);
  const [loopInSec, setLoopInSec] = useState<number | null>(null);
  const [loopOutSec, setLoopOutSec] = useState<number | null>(null);
  const [isLooping, setIsLooping] = useState(false);
  const [showWaveform, setShowWaveform] = useState(false);
  const [showPins, setShowPins] = useState(true);
  const [showAnnotateBar, setShowAnnotateBar] = useState(false);
  const [guideMode, setGuideMode] = useState<"off" | "safe" | "thirds">("off");
  const [zoomLevel, setZoomLevel] = useState<"fit" | 1 | 1.5 | 2>("fit");
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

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
  }, [recomputeRect, isPseudoFullscreen, sidebarOpen]);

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

  const handleSeek = useCallback(
    (timeSec: number) => {
      const video = videoRef.current;
      if (!video) return;
      const clamped = Math.max(
        0,
        Math.min(video.duration || durationSec, timeSec)
      );
      video.currentTime = clamped;
      setCurrentTimeSec(clamped);
    },
    [durationSec]
  );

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
    if (video.muted || video.volume === 0) {
      video.muted = false;
      const restored = volume > 0 ? volume : 0.8;
      video.volume = restored;
      setVolume(restored);
      setIsMuted(false);
    } else {
      video.muted = true;
      setIsMuted(true);
    }
  }, [volume]);

  const handleVolumeChange = useCallback((nextVol: number) => {
    const clamped = Math.min(1, Math.max(0, nextVol));
    setVolume(clamped);
    const video = videoRef.current;
    if (video) {
      video.volume = clamped;
      video.muted = clamped === 0;
    }
    setIsMuted(clamped === 0);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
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
    const authorName = guestMode ? guestName ?? "Guest Reviewer" : "Studio Member";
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
    setShowAnnotateBar(false);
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

  const handleToggleAnnotate = () => {
    setShowAnnotateBar((prev) => {
      const next = !prev;
      if (next && tool === "select") {
        setTool("freehand");
        videoRef.current?.pause();
      } else if (!next) {
        setTool("select");
      }
      return next;
    });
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

  const handleDownloadStill = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `${asset.title.replace(/\.[^.]+$/, "")}-f${currentFrame}.png`;
      a.click();
      showToast("Still frame downloaded");
    } catch {
      showToast("Unable to export frame from cross-origin video");
    }
  }, [asset.title, currentFrame, showToast]);

  const handleSetFrameAsThumb = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    try {
      const maxEdge = 640;
      const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
      const cw = Math.max(2, Math.round((video.videoWidth * scale) / 2) * 2);
      const ch = Math.max(2, Math.round((video.videoHeight * scale) / 2) * 2);
      const canvas = document.createElement("canvas");
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, cw, ch);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/webp", 0.84)
      );
      if (!blob) return;

      if (workspaceIdParam) {
        const res = await fetch(
          `/api/uploads/${version.id}/poster?workspaceId=${encodeURIComponent(workspaceIdParam)}`,
          {
            method: "POST",
            headers: { "Content-Type": "image/webp" },
            body: blob,
          }
        );
        if (!res.ok) throw new Error("Failed to save thumbnail");
      }
      showToast("Frame set as clip thumbnail");
    } catch {
      showToast("Could not update thumbnail");
    }
  }, [version.id, workspaceIdParam, showToast]);

  const pendingRestoreRef = useRef<{ time: number; playing: boolean } | null>(
    null
  );
  const activeVideoSrc =
    qualityMode === "original"
      ? version.videoUrl
      : version.proxyUrl || version.videoUrl;

  const fpsNumeric = version.fpsDen > 0 ? version.fpsNum / version.fpsDen : 30;
  const fpsLabel = `${Number.isInteger(fpsNumeric) ? fpsNumeric : fpsNumeric.toFixed(2)} fps`;
  const qualityHeight = Math.min(
    videoDims.width || version.width,
    videoDims.height || version.height
  );
  const qualityLabel = qualityHeight >= 1080 ? "1080p HD" : `${qualityHeight || 720}p HD`;

  if (isCompareMode && asset.versions.length > 1) {
    return (
      <VersionComparePlayer
        asset={asset}
        onExitCompare={() => setIsCompareMode(false)}
      />
    );
  }

  const projectHomeHref = backHref ?? `/projects/${asset.projectId}`;

  return (
    <div
      className={
        isPseudoFullscreen
          ? "fixed inset-0 z-50 flex bg-canvas"
          : "flex h-full min-h-0 bg-canvas"
      }
    >
      {/* Far-Left Global Icon Rail (Frame.io 1:1) */}
      {!guestMode && !isPseudoFullscreen ? (
        <GlobalIconRail
          notifications={versionComments
            .filter((c) => c.parentId === null)
            .slice(0, 4)
            .map((c) => ({
              id: c.id,
              actor: c.authorName,
              action: "commented",
              highlight:
                c.timecodeMs !== null
                  ? formatTimeDisplay({
                      timeSec: c.timecodeMs / 1000,
                      fps,
                      dropFrame: version.dropFrame,
                      isVfr: version.isVfr,
                      mode: displayMode,
                    })
                  : undefined,
              clipTitle: c.body,
              timeLabel: c.createdAt,
              href: `#${c.id}`,
            }))}
          onGoHome={() => router.push(projectHomeHref)}
          onFocusSearch={() => router.push(projectHomeHref)}
          onUploadClip={() => router.push(projectHomeHref)}
          onOpenShortcuts={() => setSidebarOpen(true)}
        />
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      {/* Sleek Top Player Header (hidden on view-only guest share links) */}
      {!guestMode || allowComments ? (
      <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-sidebar px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {!guestMode ? (
            <button
              type="button"
              onClick={() => router.push(backHref ?? `/projects/${asset.projectId}`)}
              aria-label="Back to project grid"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : null}

          <h1 className="truncate text-sm font-semibold text-text-primary">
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
            className="rounded-md border border-border-subtle bg-surface px-2.5 py-1 text-xs font-medium tabular-nums text-text-primary focus:border-accent focus:outline-none"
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
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 text-[11px] font-medium text-text-primary transition-colors hover:bg-surface-hover"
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

        <div className="flex items-center gap-2">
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
              className="inline-flex h-7 items-center gap-1.5 rounded-md bg-cta px-3 text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share
            </button>
          ) : null}

          {showCommentsUi ? (
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label={sidebarOpen ? "Hide comments panel" : "Show comments panel"}
            title={sidebarOpen ? "Hide panel" : "Show panel"}
            className="hidden h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface hover:text-text-primary lg:flex"
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
          ) : null}
        </div>
      </header>
      ) : null}

      {/* Main Split: Video Theatre + Comments/Fields Sidebar */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* Left/Center Video Theatre */}
        <section className="flex min-h-[420px] shrink-0 flex-col bg-media lg:min-h-0 lg:flex-1 lg:shrink">
          {/* Cinema Canvas Area */}
          <div
            ref={theatreRef}
            className="relative flex min-h-[320px] flex-1 items-center justify-center overflow-hidden bg-media"
          >
            {mediaError ? (
              <div
                role="alert"
                className="rounded-lg bg-danger-bg px-4 py-3 text-xs text-danger-fg"
              >
                {mediaError}
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  src={activeVideoSrc}
                  poster={version.posterUrl || undefined}
                  playsInline
                  preload="auto"
                  onClick={tool === "select" ? handleTogglePlay : undefined}
                  onLoadedMetadata={(e) => {
                    const el = e.currentTarget;
                    setDurationSec(el.duration || version.durationMs / 1000);
                    setVideoDims({
                      width: el.videoWidth || version.width,
                      height: el.videoHeight || version.height,
                    });
                    setMediaError(null);
                    if (pendingRestoreRef.current) {
                      const { time, playing } = pendingRestoreRef.current;
                      pendingRestoreRef.current = null;
                      el.currentTime = Math.min(
                        el.duration || time,
                        Math.max(0, time)
                      );
                      if (playing) {
                        void el.play().catch(() => {});
                      }
                    }
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onError={() =>
                    setMediaError(
                      "Video failed to load. Check fixture or signed URL."
                    )
                  }
                  style={
                    zoomLevel !== "fit"
                      ? {
                          transform: `scale(${zoomLevel})`,
                          transition: "transform 180ms cubic-bezier(0.16,1,0.3,1)",
                        }
                      : {
                          transition: "transform 180ms cubic-bezier(0.16,1,0.3,1)",
                        }
                  }
                  className="h-full w-full cursor-pointer object-contain"
                />

                {/* Real Pixel-Locked Safe Zone / Rule of Thirds Guides Overlay */}
                {guideMode !== "off" && videoRect.width > 0 && videoRect.height > 0 ? (
                  <svg
                    aria-label={`Video guides: ${guideMode}`}
                    style={{
                      left: videoRect.left,
                      top: videoRect.top,
                      width: videoRect.width,
                      height: videoRect.height,
                    }}
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute z-10"
                  >
                    {guideMode === "safe" ? (
                      <>
                        <rect
                          x="5"
                          y="5"
                          width="90"
                          height="90"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="0.4"
                          strokeDasharray="2 1.5"
                          className="text-text-primary/60"
                        />
                        <rect
                          x="10"
                          y="10"
                          width="80"
                          height="80"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="0.4"
                          className="text-accent/70"
                        />
                      </>
                    ) : (
                      <>
                        <line x1="33.33" y1="0" x2="33.33" y2="100" stroke="currentColor" strokeWidth="0.35" className="text-text-primary/50" />
                        <line x1="66.66" y1="0" x2="66.66" y2="100" stroke="currentColor" strokeWidth="0.35" className="text-text-primary/50" />
                        <line x1="0" y1="33.33" x2="100" y2="33.33" stroke="currentColor" strokeWidth="0.35" className="text-text-primary/50" />
                        <line x1="0" y1="66.66" x2="100" y2="66.66" stroke="currentColor" strokeWidth="0.35" className="text-text-primary/50" />
                      </>
                    )}
                  </svg>
                ) : null}

                {/* Subtle Action Toast */}
                {actionToast ? (
                  <div
                    role="status"
                    className="animate-menu-in absolute left-1/2 top-4 z-30 -translate-x-1/2 rounded-full border border-border-strong bg-surface/95 px-3.5 py-1.5 text-xs font-medium text-text-primary shadow-xl backdrop-blur-md"
                  >
                    {actionToast}
                  </div>
                ) : null}

                {/* Centered Studio Play Button Overlay when paused */}
                {!isPlaying && tool === "select" ? (
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    aria-label="Play video"
                    className="group/play absolute left-1/2 top-1/2 z-10 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border-strong/70 bg-canvas/70 text-text-primary shadow-2xl backdrop-blur-md transition-all duration-150 hover:scale-105 hover:bg-canvas/90"
                  >
                    <Play className="ml-0.5 h-6 w-6 fill-current" />
                  </button>
                ) : null}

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

                {/* Floating On-Demand Annotation Toolbar */}
                {showAnnotateBar || tool !== "select" || draftShapes.length > 0 ? (
                  <div
                    role="toolbar"
                    aria-label="Annotation tools"
                    className="animate-menu-in absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full border border-border-strong bg-sidebar/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-md"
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
                        className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                          tool === id
                            ? "bg-accent text-accent-ink"
                            : "text-text-secondary hover:bg-surface hover:text-text-primary"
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
                            ? "scale-115 ring-2 ring-text-primary ring-offset-1 ring-offset-sidebar"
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
                        className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-full text-text-secondary hover:bg-surface hover:text-text-primary"
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => {
                        setShowAnnotateBar(false);
                        setTool("select");
                      }}
                      title="Close drawing toolbar"
                      aria-label="Close drawing toolbar"
                      className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-full text-text-muted hover:bg-surface hover:text-text-primary"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </div>

          {/* Sleek Timeline & Minimal Transport Bar */}
          <div className="border-t border-border-subtle bg-canvas">
            <TimelineScrubber
              currentTimeSec={currentTimeSec}
              durationSec={durationSec}
              comments={versionComments}
              activeCommentId={activeCommentId}
              fps={fps}
              dropFrame={version.dropFrame}
              isVfr={version.isVfr}
              displayMode={displayMode}
              showPins={showPins && showCommentsUi}
              loopInSec={loopInSec}
              loopOutSec={loopOutSec}
              waveformPeaks={waveformPeaks}
              showWaveform={showWaveform}
              spriteUrl={version.spriteUrl || null}
              videoUrl={activeVideoSrc || null}
              videoWidth={videoDims.width || version.width}
              videoHeight={videoDims.height || version.height}
              onSeek={handleSeek}
              onSelectComment={handleSelectComment}
            />

            {/* 3-Zone Studio Transport Bar */}
            <div className="grid grid-cols-3 items-center gap-2 px-3 pb-2.5 pt-1">
              {/* Left: Play, Loop, Speed, Mute */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-text-primary transition-colors hover:bg-surface"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsLooping((prev) => !prev)}
                  title="Toggle Loop Range"
                  aria-label="Toggle loop range"
                  aria-pressed={isLooping}
                  className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                    isLooping
                      ? "bg-accent-soft text-accent"
                      : "text-text-secondary hover:bg-surface hover:text-text-primary"
                  }`}
                >
                  <Repeat className="h-3.5 w-3.5" />
                </button>

                <select
                  aria-label="Playback speed"
                  value={playbackRate}
                  onChange={(e) => {
                    const rate = Number(e.target.value);
                    setPlaybackRate(rate);
                    if (videoRef.current) videoRef.current.playbackRate = rate;
                  }}
                  className="h-7 rounded-md bg-transparent px-1.5 text-xs font-medium tabular-nums text-text-secondary transition-colors hover:bg-surface hover:text-text-primary focus:outline-none"
                >
                  {SPEED_OPTIONS.map((r) => (
                    <option key={r} value={r} className="bg-surface">
                      {r.toFixed(1)}×
                    </option>
                  ))}
                </select>

                {/* Volume Mute + Smooth Hover-Expanding Volume Slider */}
                <div className="group/vol flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-surface">
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    aria-label={isMuted ? "Unmute" : "Mute"}
                    className="flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:text-text-primary"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <div className="flex w-16 items-center overflow-hidden transition-[width,opacity] duration-200 sm:w-20">
                    <input
                      type="range"
                      aria-label="Volume"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => handleVolumeChange(Number(e.target.value))}
                      className="h-1 w-full cursor-pointer accent-accent"
                    />
                  </div>
                </div>
              </div>

              {/* Center: Crisp Frame Step + Timecode */}
              <div className="flex items-center justify-center gap-1">
                <button
                  type="button"
                  onClick={() => handleStepFrame(-1)}
                  title="Previous frame (←)"
                  aria-label="Step back 1 frame"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={cycleDisplayMode}
                  title="Click to toggle SMPTE / Frames / Seconds"
                  className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 py-1 text-[13px] font-medium tabular-nums text-text-primary transition-colors hover:bg-surface-hover"
                >
                  <span>{formattedCurrentTime}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-text-muted" />
                </button>

                <button
                  type="button"
                  onClick={() => handleStepFrame(1)}
                  title="Next frame (→)"
                  aria-label="Step forward 1 frame"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Right: Editor controls (hidden on view-only guest links) + Settings */}
              <div className="flex items-center justify-end gap-1">
                {showCommentsUi ? (
                  <>
                    <button
                      type="button"
                      onClick={handleToggleAnnotate}
                      title="Draw annotation"
                      aria-label="Toggle drawing tools"
                      aria-pressed={showAnnotateBar || tool !== "select"}
                      className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                        showAnnotateBar || tool !== "select"
                          ? "bg-accent-soft text-accent"
                          : "text-text-secondary hover:bg-surface hover:text-text-primary"
                      }`}
                    >
                      <PenTool className="h-3.5 w-3.5" />
                    </button>

                    <div className="hidden items-center gap-0.5 rounded-md bg-surface/60 p-0.5 font-mono text-[10px] sm:flex">
                      <button
                        type="button"
                        onClick={handleSetLoopIn}
                        title="Set Loop In (I)"
                        aria-label="Set loop in point"
                        className={`rounded px-1.5 py-0.5 transition-colors ${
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
                        className={`rounded px-1.5 py-0.5 transition-colors ${
                          loopOutSec !== null
                            ? "bg-accent-soft text-accent"
                            : "text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        Out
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
                          className="rounded p-0.5 text-text-muted hover:text-text-primary"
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
                          : "text-text-secondary hover:bg-surface hover:text-text-primary"
                      }`}
                    >
                      <AudioWaveform className="h-4 w-4" />
                    </button>

                    {/* Comment Pins Visibility Toggle (Frame.io MapPin) */}
                    <button
                      type="button"
                      onClick={() => setShowPins((prev) => !prev)}
                      title={showPins ? "Hide timeline comment pins" : "Show timeline comment pins"}
                      aria-label="Toggle timeline comment pins"
                      aria-pressed={showPins}
                      className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                        showPins
                          ? "text-text-primary hover:bg-surface"
                          : "text-text-muted hover:bg-surface hover:text-text-primary"
                      }`}
                    >
                      <MapPin className="h-4 w-4" />
                    </button>
                  </>
                ) : null}

                {/* Player Settings Gear with HD Badge (Quality, Guides, Zoom, Set Frame as Thumb, Download Still) */}
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      aria-label="Player settings"
                      title="Quality, Guides, Zoom & Frame Capture"
                      className="relative flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
                    >
                      <Settings className="h-4 w-4" />
                      <span className="pointer-events-none absolute -right-0.5 top-0.5 rounded bg-cta px-1 py-[1px] text-[8px] font-bold leading-none text-cta-ink">
                        {qualityMode === "540p" ? "SD" : "HD"}
                      </span>
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align="end"
                      side="top"
                      sideOffset={8}
                      className="animate-menu-in z-50 min-w-[228px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
                    >
                      {/* Honest Quality Submenu — only lists streams that actually exist */}
                      <DropdownMenu.Sub>
                        <DropdownMenu.SubTrigger className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover">
                          <span className="flex items-center gap-2">
                            <Play className="h-3.5 w-3.5 text-text-secondary" />
                            Quality
                          </span>
                          <span className="text-[11px] font-semibold text-text-secondary">
                            {qualityMode === "original" || !version.proxyUrl
                              ? qualityLabel
                              : "720p Proxy"}
                          </span>
                        </DropdownMenu.SubTrigger>
                        <DropdownMenu.Portal>
                          <DropdownMenu.SubContent className="animate-menu-in z-50 min-w-[180px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl">
                            {(version.proxyUrl
                              ? ([
                                  { id: "auto", label: "720p Fast Proxy" },
                                  {
                                    id: "original",
                                    label: `Original (${qualityLabel})`,
                                  },
                                ] as const)
                              : ([
                                  {
                                    id: "original",
                                    label: `Original (${qualityLabel})`,
                                  },
                                ] as const)
                            ).map((q) => {
                              const isSelected = version.proxyUrl
                                ? (q.id === "original" &&
                                    qualityMode === "original") ||
                                  (q.id === "auto" &&
                                    qualityMode !== "original")
                                : true;
                              return (
                                <DropdownMenu.Item
                                  key={q.id}
                                  onSelect={() => {
                                    const nextSrc =
                                      q.id === "original"
                                        ? version.videoUrl
                                        : version.proxyUrl || version.videoUrl;
                                    if (
                                      nextSrc !== activeVideoSrc &&
                                      videoRef.current
                                    ) {
                                      pendingRestoreRef.current = {
                                        time: videoRef.current.currentTime || 0,
                                        playing: !videoRef.current.paused,
                                      };
                                    }
                                    setQualityMode(q.id);
                                    showToast(`Quality set to ${q.label}`);
                                  }}
                                  className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                                >
                                  <span>{q.label}</span>
                                  {isSelected ? (
                                    <Check className="h-3.5 w-3.5 text-accent" />
                                  ) : null}
                                </DropdownMenu.Item>
                              );
                            })}
                          </DropdownMenu.SubContent>
                        </DropdownMenu.Portal>
                      </DropdownMenu.Sub>

                      <DropdownMenu.Separator className="my-1 h-px bg-border-subtle" />

                      {/* Guides Submenu */}
                      <DropdownMenu.Sub>
                        <DropdownMenu.SubTrigger className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover">
                          <span className="flex items-center gap-2">
                            <Scan className="h-3.5 w-3.5 text-text-secondary" />
                            Guides
                          </span>
                          <span className="text-[11px] capitalize text-text-muted">
                            {guideMode === "off"
                              ? "Off"
                              : guideMode === "safe"
                                ? "Safe Zones"
                                : "Thirds"}
                          </span>
                        </DropdownMenu.SubTrigger>
                        <DropdownMenu.Portal>
                          <DropdownMenu.SubContent className="animate-menu-in z-50 min-w-[152px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl">
                            {(
                              [
                                { id: "off", label: "Off" },
                                { id: "safe", label: "Safe Zones (90/80%)" },
                                { id: "thirds", label: "Rule of Thirds" },
                              ] as const
                            ).map((g) => (
                              <DropdownMenu.Item
                                key={g.id}
                                onSelect={() => setGuideMode(g.id)}
                                className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                              >
                                <span>{g.label}</span>
                                {guideMode === g.id ? (
                                  <Check className="h-3.5 w-3.5 text-accent" />
                                ) : null}
                              </DropdownMenu.Item>
                            ))}
                          </DropdownMenu.SubContent>
                        </DropdownMenu.Portal>
                      </DropdownMenu.Sub>

                      {/* Zoom Submenu */}
                      <DropdownMenu.Sub>
                        <DropdownMenu.SubTrigger className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover">
                          <span className="flex items-center gap-2">
                            <ZoomIn className="h-3.5 w-3.5 text-text-secondary" />
                            Zoom
                          </span>
                          <span className="text-[11px] text-text-muted">
                            {zoomLevel === "fit" ? "Fit" : `${zoomLevel * 100}%`}
                          </span>
                        </DropdownMenu.SubTrigger>
                        <DropdownMenu.Portal>
                          <DropdownMenu.SubContent className="animate-menu-in z-50 min-w-[132px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl">
                            {(
                              [
                                { id: "fit", label: "Fit" },
                                { id: 1, label: "100%" },
                                { id: 1.5, label: "150%" },
                                { id: 2, label: "200%" },
                              ] as const
                            ).map((z) => (
                              <DropdownMenu.Item
                                key={String(z.id)}
                                onSelect={() => setZoomLevel(z.id)}
                                className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                              >
                                <span>{z.label}</span>
                                {zoomLevel === z.id ? (
                                  <Check className="h-3.5 w-3.5 text-accent" />
                                ) : null}
                              </DropdownMenu.Item>
                            ))}
                          </DropdownMenu.SubContent>
                        </DropdownMenu.Portal>
                      </DropdownMenu.Sub>

                      <DropdownMenu.Separator className="my-1 h-px bg-border-subtle" />

                      {/* Set Frame as Thumb */}
                      {!guestMode ? (
                        <DropdownMenu.Item
                          onSelect={() => void handleSetFrameAsThumb()}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover"
                        >
                          <Frame className="h-3.5 w-3.5 text-text-secondary" />
                          Set Frame as Thumb
                        </DropdownMenu.Item>
                      ) : null}

                      {/* Download Still */}
                      <DropdownMenu.Item
                        onSelect={handleDownloadStill}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover"
                      >
                        <ImageIcon className="h-3.5 w-3.5 text-text-secondary" />
                        Download Still
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>

                {!guestMode ? (
                  <button
                    type="button"
                    onClick={handleToggleFullscreen}
                    aria-label={
                      isPseudoFullscreen ? "Exit fullscreen" : "Enter fullscreen"
                    }
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
                  >
                    {isPseudoFullscreen ? (
                      <Minimize2 className="h-4 w-4" />
                    ) : (
                      <Maximize2 className="h-4 w-4" />
                    )}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        {/* Right: Smoothly Docking Comments & Fields Sidebar (hidden on view-only guest links) */}
        {showCommentsUi ? (
        <div
          aria-hidden={!sidebarOpen}
          className={`shrink-0 overflow-hidden transition-[width,opacity,transform] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            sidebarOpen
              ? "w-full opacity-100 lg:h-full lg:w-[384px] lg:translate-x-0"
              : "pointer-events-none h-0 w-full opacity-0 lg:h-full lg:w-0 lg:translate-x-3"
          }`}
        >
          <CommentSidebar
            assetTitle={asset.title}
            fieldMeta={{
              reviewStatus,
              width: videoDims.width || version.width,
              height: videoDims.height || version.height,
              durationMs: Math.round(durationSec * 1000) || version.durationMs,
              sizeBytes: version.sizeBytes,
              fpsLabel,
              versionNumber: version.versionNumber,
              uploadedBy: version.uploadedBy,
            }}
            comments={versionComments}
            activeCommentId={activeCommentId}
            currentTimeSec={currentTimeSec}
            currentFrame={currentFrame}
            fps={fps}
            dropFrame={version.dropFrame}
            isVfr={version.isVfr}
            displayMode={displayMode}
            draftShapes={draftShapes}
            isAnnotating={showAnnotateBar || tool !== "select"}
            guestMode={guestMode}
            guestName={guestName}
            onSelectComment={handleSelectComment}
            onSubmitComment={handleSubmitComment}
            onToggleResolve={handleToggleResolve}
            onToggleAnnotate={handleToggleAnnotate}
            onClearDraftShapes={() => setDraftShapes([])}
          />
        </div>
        ) : null}
      </div>
      </div>
    </div>
  );
}
