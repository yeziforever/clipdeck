"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Copy,
  Download,
  ExternalLink,
  Film,
  FolderInput,
  Link2,
  MessageCircleMore,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Share2,
  Trash2,
  Upload,
} from "lucide-react";
import type { MockAsset, MockFolder, ReviewStatus } from "@/lib/mock/data";
import { formatAspectRatio } from "@/lib/projection";
import { formatShortDuration } from "@/lib/timecode";
import type { VisibleCardFields } from "@/components/shell/TopBar";
import { StatusPill } from "./StatusPill";

interface AssetCardProps {
  asset: MockAsset;
  selected: boolean;
  isDeleting?: boolean;
  reviewHref?: string;
  folders?: MockFolder[];
  isDeletedView?: boolean;
  visibleFields?: VisibleCardFields;
  onCardContextMenu?: (asset: MockAsset, pos: { x: number; y: number }) => void;
  onToggleSelect: (id: string) => void;
  onStatusChange: (id: string, next: ReviewStatus) => void;
  onCreateShareLink?: (asset: MockAsset) => void;
  onDownload?: (asset: MockAsset) => void;
  onDuplicate?: (asset: MockAsset) => void;
  onRename?: (asset: MockAsset) => void;
  onMoveToFolder?: (assetId: string, folderId: string | null) => void;
  onUploadNewVersion?: (asset: MockAsset) => void;
  onDelete?: (assetId: string) => void;
  onPermanentDelete?: (assetId: string) => void;
  onRestore?: (assetId: string) => void;
}

const SPRITE_COLS = 10;
const DEFAULT_SPRITE_ROWS = 2;

export function AssetCard({
  asset,
  selected,
  isDeleting = false,
  reviewHref,
  folders = [],
  isDeletedView = false,
  visibleFields = { status: true, meta: true, aspect: true },
  onCardContextMenu,
  onToggleSelect,
  onStatusChange,
  onCreateShareLink,
  onDownload,
  onDuplicate,
  onRename,
  onMoveToFolder,
  onUploadNewVersion,
  onDelete,
  onPermanentDelete,
  onRestore,
}: AssetCardProps) {
  const router = useRouter();
  const [scrubFraction, setScrubFraction] = useState<number | null>(null);
  const [spriteLoaded, setSpriteLoaded] = useState(false);
  const [spriteRows, setSpriteRows] = useState(DEFAULT_SPRITE_ROWS);
  const [posterFailed, setPosterFailed] = useState(false);
  const [videoFrameReady, setVideoFrameReady] = useState(false);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const lastSeekAtRef = useRef(0);

  const targetHref = reviewHref ?? `/review/${asset.id}`;
  const openReview = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey) {
      window.open(targetHref, "_blank", "noopener,noreferrer");
      return;
    }
    router.push(targetHref);
  };

  const activeVersion =
    asset.versions.find((v) => v.id === asset.activeVersionId) ??
    asset.versions[0];

  if (!activeVersion) return null;

  const totalSpriteFrames = SPRITE_COLS * spriteRows;
  const aspectTag = formatAspectRatio(activeVersion.width, activeVersion.height);
  const frameIndex =
    scrubFraction === null
      ? 0
      : Math.min(
          totalSpriteFrames - 1,
          Math.max(0, Math.floor(scrubFraction * totalSpriteFrames))
        );
  const col = frameIndex % SPRITE_COLS;
  const row = Math.floor(frameIndex / SPRITE_COLS);
  const bgPosX = `${(col / (SPRITE_COLS - 1)) * 100}%`;
  const bgPosY =
    spriteRows > 1 ? `${(row / (spriteRows - 1)) * 100}%` : "0%";

  return (
    <article
      onContextMenu={(e) => {
        if (!onCardContextMenu || isDeletedView) return;
        e.preventDefault();
        e.stopPropagation();
        onCardContextMenu(asset, { x: e.clientX, y: e.clientY });
      }}
      className={`group flex flex-col overflow-hidden rounded-xl border bg-surface shadow-md shadow-black/40 transition-all duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isDeleting
          ? "pointer-events-none scale-90 -translate-y-2 opacity-0"
          : "animate-card-in hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/50"
      } ${
        selected
          ? "border-cta/70 ring-1 ring-cta/35"
          : "border-border-subtle hover:border-border-strong hover:bg-surface-hover"
      }`}
    >
      {/* Tall Slender 4:5 Frame.io Media Well */}
      <div
        className="relative aspect-[4/5] w-full overflow-hidden border-b border-border-subtle bg-media"
        onMouseEnter={() => {
          router.prefetch(targetHref);
          if (!spriteLoaded && activeVersion.spriteUrl) {
            setSpriteLoaded(true);
            const img = new window.Image();
            img.onload = () => {
              if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                const videoAspect =
                  (activeVersion.width || 16) / (activeVersion.height || 9);
                const inferredRows = Math.round(
                  (img.naturalHeight / img.naturalWidth) *
                    SPRITE_COLS *
                    videoAspect
                );
                if (inferredRows >= 1 && inferredRows <= 12) {
                  setSpriteRows(inferredRows);
                }
              }
            };
            img.src = activeVersion.spriteUrl;
          }
        }}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width <= 0) return;
          const frac = Math.max(
            0,
            Math.min(1, (e.clientX - rect.left) / rect.width)
          );
          setScrubFraction(frac);

          // Live video hover-scrubbing when no sprite sheet is present
          if (!activeVersion.spriteUrl && activeVersion.videoUrl) {
            const vid = previewVideoRef.current;
            const now = performance.now();
            if (vid && now - lastSeekAtRef.current >= 60) {
              const dur =
                Number.isFinite(vid.duration) && vid.duration > 0
                  ? vid.duration
                  : activeVersion.durationMs / 1000;
              if (dur > 0) {
                lastSeekAtRef.current = now;
                vid.currentTime = Math.min(dur - 0.05, Math.max(0, frac * dur));
              }
            }
          }
        }}
        onMouseLeave={() => {
          setScrubFraction(null);
          setVideoFrameReady(false);
        }}
      >
        <button
          type="button"
          onClick={openReview}
          aria-label={`Open ${asset.title} in review player`}
          className="relative flex h-full w-full cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-left"
        >
          {scrubFraction !== null && spriteLoaded && activeVersion.spriteUrl ? (
            <div
              role="img"
              aria-label={`Preview frame ${frameIndex + 1}`}
              className="max-h-full max-w-full"
              style={{
                aspectRatio: `${activeVersion.width || 16} / ${activeVersion.height || 9}`,
                height: activeVersion.height >= activeVersion.width ? "100%" : "auto",
                width: activeVersion.width > activeVersion.height ? "100%" : "auto",
                backgroundImage: `url(${activeVersion.spriteUrl})`,
                backgroundSize: `${SPRITE_COLS * 100}% ${spriteRows * 100}%`,
                backgroundPosition: `${bgPosX} ${bgPosY}`,
                backgroundRepeat: "no-repeat",
              }}
            />
          ) : (
            <>
              {/* Base poster image stays visible so hover-scrubbing never flashes black while Range 206 buffers */}
              {activeVersion.posterUrl && !posterFailed ? (
                <img
                  src={activeVersion.posterUrl}
                  alt={asset.title}
                  loading="lazy"
                  onError={() => setPosterFailed(true)}
                  className="h-full w-full object-contain"
                />
              ) : !activeVersion.videoUrl ? (
                <div className="flex flex-col items-center gap-1.5 text-text-muted">
                  <Film className="h-7 w-7 opacity-60" />
                  <span className="font-mono text-[10px]">MP4 Ready</span>
                </div>
              ) : null}

              {/* Live video hover-scrub overlay (or fallback when poster is absent/failed) */}
              {!activeVersion.spriteUrl &&
              activeVersion.videoUrl &&
              (scrubFraction !== null ||
                !activeVersion.posterUrl ||
                posterFailed) ? (
                <video
                  ref={previewVideoRef}
                  src={
                    activeVersion.posterUrl && !posterFailed
                      ? activeVersion.videoUrl
                      : `${activeVersion.videoUrl}#t=2`
                  }
                  preload="metadata"
                  muted
                  playsInline
                  onLoadedData={() => setVideoFrameReady(true)}
                  onSeeked={() => setVideoFrameReady(true)}
                  aria-label={asset.title}
                  className={`pointer-events-none absolute inset-0 h-full w-full object-contain transition-opacity duration-150 ${
                    videoFrameReady || !activeVersion.posterUrl || posterFailed
                      ? "opacity-100"
                      : "opacity-0"
                  }`}
                />
              ) : null}
            </>
          )}
        </button>

        {/* Top-left selection checkbox */}
        <label
          className={`absolute left-2 top-2 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded border transition-opacity ${
            selected
              ? "border-accent bg-accent opacity-100"
              : "border-border-strong bg-canvas/75 opacity-0 group-hover:opacity-100"
          }`}
        >
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(asset.id)}
            aria-label={`Select ${asset.title}`}
            className="sr-only"
          />
          {selected ? (
            <span className="text-[11px] font-bold text-accent-ink">✓</span>
          ) : null}
        </label>

        {/* Top-right technical tag (aspect + version) */}
        <span className="pointer-events-none absolute right-2 top-2 rounded bg-canvas/80 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-text-secondary backdrop-blur-xs">
          {aspectTag}
          {activeVersion.versionNumber > 1
            ? ` · v${activeVersion.versionNumber}`
            : ""}
        </span>

        {/* Bottom-left comment badge (Frame.io-style speech bubble) */}
        {asset.commentCount > 0 ? (
          <div className="pointer-events-none absolute bottom-2 left-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-canvas/85 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-text-primary backdrop-blur-xs">
              <MessageCircleMore className="h-3.5 w-3.5 text-text-primary" />
              {asset.commentCount}
            </span>
          </div>
        ) : null}

        {/* Bottom-right duration pill */}
        <div className="pointer-events-none absolute bottom-2 right-2">
          <span className="rounded-md bg-canvas/85 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-text-primary backdrop-blur-xs">
            {scrubFraction !== null
              ? formatShortDuration(
                  Math.round(scrubFraction * activeVersion.durationMs)
                )
              : formatShortDuration(activeVersion.durationMs)}
          </span>
        </div>

        {/* Amber hover-scrub indicator */}
        {scrubFraction !== null ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-border-subtle">
            <div
              className="h-full bg-accent"
              style={{ width: `${scrubFraction * 100}%` }}
            />
          </div>
        ) : null}
      </div>

      {/* Slender Frame.io Card Footer: Title + Uploader/More Row + Recessed Status Box */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 px-3 py-2.5">
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={openReview}
            title={asset.title}
            className="block w-full cursor-pointer truncate text-left text-[13px] font-semibold leading-snug text-text-primary transition-colors hover:text-accent"
          >
            {asset.title}
          </button>
          <div className="flex items-center justify-between gap-1.5">
            {visibleFields.meta ? (
              <p className="min-w-0 truncate text-[12px] text-text-secondary">
                {asset.uploadedBy} · {asset.createdAtLabel}
              </p>
            ) : (
              <span />
            )}

            <div className="flex shrink-0 items-center gap-1">
              {visibleFields.aspect ? (
                <span className="text-[11px] tabular-nums text-text-muted">
                  {aspectTag}
                </span>
              ) : null}

              {!isDeletedView ? (
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      aria-label={`Actions for ${asset.title}`}
                      className="rounded p-0.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={4}
                    className="z-50 min-w-[200px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
                  >
                    {onCreateShareLink ? (
                      <DropdownMenu.Item
                        onSelect={() => onCreateShareLink(asset)}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover"
                      >
                        <Share2 className="h-3.5 w-3.5 text-text-secondary" />
                        Create Share Link
                      </DropdownMenu.Item>
                    ) : null}

                    <DropdownMenu.Item
                      onSelect={() => {
                        const target = reviewHref ?? `/review/${asset.id}`;
                        window.open(target, "_blank", "noopener,noreferrer");
                      }}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-text-secondary" />
                      Open in New Tab
                    </DropdownMenu.Item>

                    <DropdownMenu.Separator className="my-1 h-px bg-border-subtle" />

                    {onDownload ? (
                      <DropdownMenu.Item
                        onSelect={() => onDownload(asset)}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover"
                      >
                        <Download className="h-3.5 w-3.5 text-text-secondary" />
                        Download
                      </DropdownMenu.Item>
                    ) : null}

                    <DropdownMenu.Item
                      onSelect={() => {
                        const url = `${window.location.origin}${reviewHref ?? `/review/${asset.id}`}`;
                        void navigator.clipboard?.writeText(url);
                      }}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover"
                    >
                      <Link2 className="h-3.5 w-3.5 text-text-secondary" />
                      Copy Clip URL
                    </DropdownMenu.Item>

                    {onUploadNewVersion ? (
                      <DropdownMenu.Item
                        onSelect={() => onUploadNewVersion(asset)}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover"
                      >
                        <Upload className="h-3.5 w-3.5 text-text-secondary" />
                        Upload New Version
                      </DropdownMenu.Item>
                    ) : null}

                    <DropdownMenu.Separator className="my-1 h-px bg-border-subtle" />

                    {onMoveToFolder && folders.length > 0 ? (
                      <DropdownMenu.Sub>
                        <DropdownMenu.SubTrigger className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover">
                          <FolderInput className="h-3.5 w-3.5 text-text-secondary" />
                          Move to Folder
                        </DropdownMenu.SubTrigger>
                        <DropdownMenu.Portal>
                          <DropdownMenu.SubContent className="z-50 min-w-[156px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl">
                            <DropdownMenu.Item
                              onSelect={() => onMoveToFolder(asset.id, null)}
                              className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs text-text-secondary outline-none hover:bg-surface-hover hover:text-text-primary"
                            >
                              Root (No Folder)
                            </DropdownMenu.Item>
                            {folders.map((f) => (
                              <DropdownMenu.Item
                                key={f.id}
                                onSelect={() => onMoveToFolder(asset.id, f.id)}
                                className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                              >
                                {f.name}
                              </DropdownMenu.Item>
                            ))}
                          </DropdownMenu.SubContent>
                        </DropdownMenu.Portal>
                      </DropdownMenu.Sub>
                    ) : null}

                    {onDuplicate ? (
                      <DropdownMenu.Item
                        onSelect={() => onDuplicate(asset)}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover"
                      >
                        <Copy className="h-3.5 w-3.5 text-text-secondary" />
                        Duplicate
                      </DropdownMenu.Item>
                    ) : null}

                    {onRename ? (
                      <DropdownMenu.Item
                        onSelect={() => onRename(asset)}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover"
                      >
                        <Pencil className="h-3.5 w-3.5 text-text-secondary" />
                        Rename
                      </DropdownMenu.Item>
                    ) : null}

                    {onDelete ? (
                      <>
                        <DropdownMenu.Separator className="my-1 h-px bg-border-subtle" />
                        <DropdownMenu.Item
                          onSelect={() => onDelete(asset.id)}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-danger-fg outline-none hover:bg-danger-bg focus:bg-danger-bg"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </DropdownMenu.Item>
                      </>
                    ) : null}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            ) : null}
          </div>
          </div>
        </div>

        {/* Recessed Status Sub-Box (Frame.io 1:1) */}
        {isDeletedView ? (
          <div className="flex items-center justify-between gap-1.5 rounded-lg border border-border-subtle bg-canvas/35 px-2 py-2">
            {onRestore ? (
              <button
                type="button"
                onClick={() => onRestore(asset.id)}
                className="inline-flex items-center gap-1 rounded bg-surface px-2 py-1 text-[11px] font-medium text-text-primary transition-colors hover:bg-surface-hover"
              >
                <RotateCcw className="h-3 w-3" />
                Restore
              </button>
            ) : null}
            {onPermanentDelete ? (
              <button
                type="button"
                onClick={() => onPermanentDelete(asset.id)}
                aria-label={`Delete ${asset.title} forever`}
                className="inline-flex items-center gap-1 rounded bg-danger-bg px-2 py-1 text-[11px] font-medium text-danger-fg transition-opacity hover:opacity-90"
              >
                <Trash2 className="h-3 w-3" />
                Delete
              </button>
            ) : null}
          </div>
        ) : visibleFields.status ? (
          <div className="rounded-lg border border-border-subtle bg-canvas/35 px-2.5 py-2">
            <p className="mb-1.5 text-[11px] font-medium text-text-muted">
              Status
            </p>
            <StatusPill
              status={asset.reviewStatus}
              onChange={(next) => onStatusChange(asset.id, next)}
            />
          </div>
        ) : null}
      </div>
    </article>
  );
}
