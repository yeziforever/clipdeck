"use client";

import Link from "next/link";
import { AlertCircle, Film, MessageSquare, RotateCcw } from "lucide-react";
import type { MockAsset, MockFolder, ReviewStatus } from "@/lib/mock/data";
import { formatBytes } from "@/lib/mock/data";
import { formatAspectRatio } from "@/lib/projection";
import { formatShortDuration } from "@/lib/timecode";
import type {
  GridAppearance,
  VisibleCardFields,
} from "@/components/shell/TopBar";
import { AssetCard } from "./AssetCard";
import { StatusPill } from "./StatusPill";

interface AssetGridProps {
  assets: MockAsset[];
  selectedIds: Set<string>;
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
  onStatusChange: (id: string, next: ReviewStatus) => void;
  onCreateShareLink?: (asset: MockAsset) => void;
  onDownloadAsset?: (asset: MockAsset) => void;
  onDuplicateAsset?: (asset: MockAsset) => void;
  onRenameAsset?: (asset: MockAsset) => void;
  onMoveAsset?: (assetId: string, folderId: string | null) => void;
  onUploadNewVersion?: (asset: MockAsset) => void;
  onDeleteAsset?: (assetId: string) => void;
  onRestoreAsset?: (assetId: string) => void;
  onResetFilters?: () => void;
}

export function AssetGrid({
  assets,
  selectedIds,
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
  onStatusChange,
  onCreateShareLink,
  onDownloadAsset,
  onDuplicateAsset,
  onRenameAsset,
  onMoveAsset,
  onUploadNewVersion,
  onDeleteAsset,
  onRestoreAsset,
  onResetFilters,
}: AssetGridProps) {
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
              <div className="aspect-square animate-pulse bg-surface-hover" />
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

  if (assets.length === 0) {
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
                    <Link
                      href={reviewHref}
                      className="block truncate text-[13px] font-semibold text-text-primary hover:text-accent"
                    >
                      {asset.title}
                    </Link>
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
              ? "grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8"
              : appearance.size === "lg"
                ? "grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                : "grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-7"
          }
        >
          {assets.map((asset) => (
            <AssetCard
              key={asset.id}
              asset={asset}
              selected={selectedIds.has(asset.id)}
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
              onRestore={onRestoreAsset}
            />
          ))}
        </div>
      )}
    </div>
  );
}
