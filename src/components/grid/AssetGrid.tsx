"use client";

import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUp,
  Film,
  MessageSquare,
  MoreHorizontal,
  RotateCcw,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import type { MockAsset, MockFolder, ReviewStatus } from "@/lib/mock/data";
import { formatBytes } from "@/lib/mock/data";
import { formatAspectRatio } from "@/lib/projection";
import { formatShortDuration } from "@/lib/timecode";
import type {
  GridAppearance,
  VisibleCardFields,
} from "@/components/shell/TopBar";
import type { UploadQueueItem } from "@/components/upload/UploadQueueDrawer";
import { AssetCard } from "./AssetCard";
import { StatusPill } from "./StatusPill";

interface AssetGridProps {
  assets: MockAsset[];
  uploadingItems?: UploadQueueItem[];
  selectedIds: Set<string>;
  deletingIds?: Set<string>;
  workspaceId?: string | null;
  folders?: MockFolder[];
  isDeletedView?: boolean;
  appearance?: GridAppearance;
  visibleFields?: VisibleCardFields;
  onCardContextMenu?: (asset: MockAsset, pos: { x: number; y: number }) => void;
  isLoading?: boolean;
  errorMessage?: string | null;
  emptyTitle?: string;
  emptyDescription?: string;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onClearSelection?: () => void;
  onStatusChange: (id: string, next: ReviewStatus) => void;
  onBulkStatusChange?: (ids: string[], next: ReviewStatus) => void;
  onBulkShare?: (ids: string[]) => void;
  onBulkDelete?: (ids: string[]) => void;
  onBulkPermanentDelete?: (ids: string[]) => void;
  onBulkRestore?: (ids: string[]) => void;
  onCreateShareLink?: (asset: MockAsset) => void;
  onDownloadAsset?: (asset: MockAsset) => void;
  onDuplicateAsset?: (asset: MockAsset) => void;
  onRenameAsset?: (asset: MockAsset) => void;
  onMoveAsset?: (assetId: string, folderId: string | null) => void;
  onUploadNewVersion?: (asset: MockAsset) => void;
  onDeleteAsset?: (assetId: string) => void;
  onPermanentDeleteAsset?: (assetId: string) => void;
  onRestoreAsset?: (assetId: string) => void;
  onResetFilters?: () => void;
}

export function AssetGrid({
  assets,
  uploadingItems = [],
  selectedIds,
  deletingIds = new Set(),
  workspaceId,
  folders = [],
  isDeletedView = false,
  appearance = { layout: "grid", size: "md" },
  visibleFields = { status: true, meta: true, aspect: true },
  onCardContextMenu,
  isLoading = false,
  errorMessage = null,
  emptyTitle = "No assets found",
  emptyDescription = "Upload a review proxy or clear your active search filters.",
  onToggleSelect,
  onToggleSelectAll,
  onClearSelection,
  onStatusChange,
  onBulkStatusChange,
  onBulkShare,
  onBulkDelete,
  onBulkPermanentDelete,
  onBulkRestore,
  onCreateShareLink,
  onDownloadAsset,
  onDuplicateAsset,
  onRenameAsset,
  onMoveAsset,
  onUploadNewVersion,
  onDeleteAsset,
  onPermanentDeleteAsset,
  onRestoreAsset,
  onResetFilters,
}: AssetGridProps) {
  const router = useRouter();
  const totalBytes = assets.reduce((acc, asset) => {
    const active =
      asset.versions.find((v) => v.id === asset.activeVersionId) ??
      asset.versions[0];
    return acc + (active?.sizeBytes ?? 0);
  }, 0);

  if (errorMessage) {
    return (
      <div
        role="alert"
        className="m-6 flex flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface px-6 py-12 text-center"
      >
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-danger-bg text-danger-fg">
          <AlertCircle className="h-5 w-5" />
        </div>
        <h2 className="text-sm font-semibold text-text-primary">
          Unable to load assets
        </h2>
        <p className="mt-1 max-w-md text-xs text-text-secondary">
          {errorMessage}
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="p-4">
        <div className="mb-3 h-5 w-44 animate-pulse rounded bg-surface" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-7">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-lg border border-border-subtle bg-surface"
            >
              <div className="aspect-[4/5] animate-pulse bg-surface-hover" />
              <div className="space-y-2 p-2.5">
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-surface-hover" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-surface-hover" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const activeUploads = isDeletedView
    ? []
    : uploadingItems.filter(
        (item) => item.status === "probing" || item.status === "uploading"
      );

  if (assets.length === 0 && activeUploads.length === 0) {
    return (
      <div className="m-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface/50 px-6 py-16 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface text-text-muted">
          <Film className="h-5 w-5" />
        </div>
        <h2 className="text-sm font-semibold text-text-primary">{emptyTitle}</h2>
        <p className="mt-1 max-w-sm text-xs text-text-secondary">
          {emptyDescription}
        </p>
        {onResetFilters ? (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        ) : null}
      </div>
    );
  }

  const allSelected =
    assets.length > 0 && assets.every((a) => selectedIds.has(a.id));

  return (
    <div className="flex-1 overflow-y-auto p-4">
      {/* Selection Summary Row */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5 text-[12px] text-text-secondary">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={onToggleSelectAll}
              aria-label="Select all assets"
              className="h-3.5 w-3.5 rounded border-border-strong bg-surface accent-accent"
            />
            <span className="font-medium tabular-nums">
              {assets.length} {assets.length === 1 ? "Asset" : "Assets"} •{" "}
              {formatBytes(totalBytes)}
            </span>
          </label>
          {selectedIds.size > 0 ? (
            <span className="rounded bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
              {selectedIds.size} selected
            </span>
          ) : null}
        </div>
      </div>

      {/* Responsive Dense Grid OR List View */}
      {appearance.layout === "list" ? (
        <div className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface">
          {assets.map((asset) => {
            const active =
              asset.versions.find((v) => v.id === asset.activeVersionId) ??
              asset.versions[0];
            const reviewHref = workspaceId
              ? `/review/${asset.id}?workspaceId=${workspaceId}`
              : `/review/${asset.id}`;
            return (
              <div
                key={asset.id}
                onContextMenu={(e) => {
                  if (!onCardContextMenu || isDeletedView) return;
                  e.preventDefault();
                  e.stopPropagation();
                  onCardContextMenu(asset, { x: e.clientX, y: e.clientY });
                }}
                className="flex items-center justify-between gap-4 px-4 py-2.5 transition-colors hover:bg-surface-hover"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded bg-media">
                    {active?.posterUrl ? (
                      <img
                        src={active.posterUrl}
                        alt={asset.title}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <Film className="h-4 w-4 text-text-muted" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey) {
                          window.open(reviewHref, "_blank", "noopener,noreferrer");
                          return;
                        }
                        router.push(reviewHref);
                      }}
                      className="block w-full cursor-pointer truncate text-left text-[13px] font-semibold text-text-primary hover:text-accent"
                    >
                      {asset.title}
                    </button>
                    {visibleFields.meta ? (
                      <p className="truncate text-[12px] text-text-secondary">
                        {asset.uploadedBy} · {asset.createdAtLabel}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-4">
                  {active ? (
                    <span className="text-xs tabular-nums text-text-secondary">
                      {formatShortDuration(active.durationMs)}
                    </span>
                  ) : null}
                  {visibleFields.aspect && active ? (
                    <span className="hidden font-mono text-xs text-text-muted sm:inline">
                      {formatAspectRatio(active.width, active.height)}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-text-secondary">
                    <MessageSquare className="h-3.5 w-3.5 text-text-muted" />
                    {asset.commentCount}
                  </span>
                  {visibleFields.status ? (
                    <StatusPill
                      status={asset.reviewStatus}
                      onChange={(next) => onStatusChange(asset.id, next)}
                    />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className={
            appearance.size === "sm"
              ? "grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 2xl:grid-cols-8"
              : appearance.size === "lg"
                ? "grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
                : "grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7"
          }
        >
          {/* Inline Uploading Cards with Circular SVG Progress Ring (Frame.io 1:1) */}
          {activeUploads.map((item) => {
            const pct = Math.min(99, Math.max(1, Math.round(item.progressPct)));
            const radius = 34;
            const circumference = 2 * Math.PI * radius;
            const offset = circumference * (1 - pct / 100);
            return (
              <article
                key={item.id}
                aria-label={`Uploading ${item.filename}`}
                className="animate-menu-in flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-md shadow-black/40"
              >
                <div className="relative flex aspect-[4/5] w-full items-center justify-center border-b border-border-subtle bg-surface-hover/70">
                  <div className="absolute left-2 top-2 h-5 w-5 rounded border border-border-strong bg-canvas/40" />
                  {/* Animated Circular Progress Ring */}
                  <div className="relative flex h-24 w-24 items-center justify-center">
                    <svg className="h-24 w-24 -rotate-90" viewBox="0 0 84 84">
                      <circle
                        cx="42"
                        cy="42"
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        className="text-border-strong"
                      />
                      <circle
                        cx="42"
                        cy="42"
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={offset}
                        className="text-cta transition-[stroke-dashoffset] duration-300 ease-out"
                      />
                    </svg>
                    <span className="absolute text-base font-semibold tabular-nums text-text-primary">
                      {pct}
                      <span className="ml-0.5 text-xs text-text-secondary">
                        %
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-2.5 px-3 py-2.5">
                  <div className="space-y-0.5">
                    <p
                      title={item.filename}
                      className="truncate text-[13px] font-semibold text-text-primary"
                    >
                      {item.filename}
                    </p>
                    <div className="flex items-center justify-between gap-1 text-[12px] text-text-secondary">
                      <span className="flex min-w-0 items-center gap-1 truncate tabular-nums">
                        <ArrowUp className="h-3.5 w-3.5 shrink-0 animate-bounce text-cta" />
                        <span className="truncate">
                          {item.etaLabel ?? "Uploading"}
                          {item.speedMbps
                            ? ` (${item.speedMbps.toFixed(1)} Mb/s)`
                            : ""}
                        </span>
                      </span>
                      <MoreHorizontal className="h-4 w-4 shrink-0 text-text-muted" />
                    </div>
                  </div>

                  <div className="rounded-lg border border-border-subtle bg-canvas/35 px-2.5 py-2">
                    <p className="text-[11px] font-medium text-text-muted">
                      Status
                    </p>
                    <div className="mt-1.5 h-5" />
                  </div>
                </div>
              </article>
            );
          })}

          {assets.map((asset) => (
            <AssetCard
              key={asset.id}
              asset={asset}
              selected={selectedIds.has(asset.id)}
              isDeleting={deletingIds.has(asset.id)}
              folders={folders}
              isDeletedView={isDeletedView}
              visibleFields={visibleFields}
              onCardContextMenu={onCardContextMenu}
              reviewHref={
                workspaceId
                  ? `/review/${asset.id}?workspaceId=${workspaceId}`
                  : `/review/${asset.id}`
              }
              onToggleSelect={onToggleSelect}
              onStatusChange={onStatusChange}
              onCreateShareLink={onCreateShareLink}
              onDownload={onDownloadAsset}
              onDuplicate={onDuplicateAsset}
              onRename={onRenameAsset}
              onMoveToFolder={onMoveAsset}
              onUploadNewVersion={onUploadNewVersion}
              onDelete={onDeleteAsset}
              onPermanentDelete={onPermanentDeleteAsset}
              onRestore={onRestoreAsset}
            />
          ))}
        </div>
      )}

      {/* Mathematically Centered Floating Bulk Selection Action Bar */}
      {selectedIds.size > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4">
          <div
            role="region"
            aria-label="Bulk actions"
            className="animate-bar-in pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-border-strong bg-sidebar/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md"
          >
            <span className="rounded-lg bg-surface px-2.5 py-1 text-xs font-semibold tabular-nums text-text-primary">
              {selectedIds.size} selected
            </span>

            <div className="h-4 w-px bg-border-subtle" />

            {!isDeletedView && onBulkShare ? (
              <button
                type="button"
                onClick={() => onBulkShare(Array.from(selectedIds))}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cta px-3 text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover active:scale-95"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </button>
            ) : null}

            {!isDeletedView && onBulkStatusChange ? (
              <select
                aria-label="Bulk set status"
                defaultValue=""
                onChange={(e) => {
                  const val = e.target.value as ReviewStatus | "";
                  if (val) {
                    onBulkStatusChange(Array.from(selectedIds), val);
                    e.target.value = "";
                  }
                }}
                className="h-8 rounded-lg border border-border-subtle bg-surface px-2.5 text-xs font-medium text-text-primary focus:border-accent focus:outline-none"
              >
                <option value="" disabled className="bg-surface">
                  Set Status…
                </option>
                <option value="needs_review" className="bg-surface">
                  Needs Review
                </option>
                <option value="in_progress" className="bg-surface">
                  In Progress
                </option>
                <option value="revisions" className="bg-surface">
                  Revisions
                </option>
                <option value="approved" className="bg-surface">
                  Approved
                </option>
              </select>
            ) : null}

            {isDeletedView ? (
              <>
                {onBulkRestore ? (
                  <button
                    type="button"
                    onClick={() => onBulkRestore(Array.from(selectedIds))}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-surface px-3 text-xs font-semibold text-text-primary transition-colors hover:bg-surface-hover active:scale-95"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore ({selectedIds.size})
                  </button>
                ) : null}
                {onBulkPermanentDelete ? (
                  <button
                    type="button"
                    onClick={() => onBulkPermanentDelete(Array.from(selectedIds))}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-danger-bg px-3 text-xs font-semibold text-danger-fg transition-opacity hover:opacity-90 active:scale-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Forever ({selectedIds.size})
                  </button>
                ) : null}
              </>
            ) : onBulkDelete ? (
              <button
                type="button"
                onClick={() => onBulkDelete(Array.from(selectedIds))}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-danger-bg px-3 text-xs font-semibold text-danger-fg transition-opacity hover:opacity-90 active:scale-95"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete ({selectedIds.size})
              </button>
            ) : null}

            {onClearSelection ? (
              <button
                type="button"
                onClick={onClearSelection}
                aria-label="Clear selection"
                title="Clear selection"
                className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
