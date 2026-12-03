"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Folder,
  Images,
  LayoutGrid,
  List,
  ListFilter,
  Plus,
  Trash2,
} from "lucide-react";
import type { MockProject } from "@/lib/mock/data";
import { formatBytes } from "@/lib/mock/data";

interface ProjectSidebarProps {
  project: MockProject;
  open: boolean;
  widthPx?: number;
  onWidthChange?: (nextWidth: number) => void;
  selectedFolderId: string | null;
  showDeleted: boolean;
  showShareLinks?: boolean;
  shareLinkCount?: number;
  storageUsedBytes?: number;
  storageQuotaBytes?: number;
  memberCount?: number;
  onSelectFolder: (folderId: string | null) => void;
  onSelectDeleted: () => void;
  onSelectShareLinks?: () => void;
  onOpenShareModal: () => void;
  onCreateFolder?: () => void;
}

export function ProjectSidebar({
  project,
  open,
  widthPx = 264,
  onWidthChange,
  selectedFolderId,
  showDeleted,
  showShareLinks = false,
  shareLinkCount = 0,
  storageUsedBytes = 0,
  storageQuotaBytes = 10 * 1024 * 1024 * 1024,
  memberCount = 1,
  onSelectFolder,
  onSelectDeleted,
  onSelectShareLinks,
  onOpenShareModal,
  onCreateFolder,
}: ProjectSidebarProps) {
  const [assetsExpanded, setAssetsExpanded] = useState(true);
  const [collectionsExpanded, setCollectionsExpanded] = useState(false);
  const [isResizing, setIsResizing] = useState(false);

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onWidthChange) return;
    e.preventDefault();
    setIsResizing(true);
    const startX = e.clientX;
    const startWidth = widthPx;

    const onMove = (ev: PointerEvent) => {
      const next = Math.min(420, Math.max(210, startWidth + (ev.clientX - startX)));
      onWidthChange(Math.round(next));
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <aside
      aria-label="Project drawer"
      aria-hidden={!open}
      style={{ width: open ? `${widthPx}px` : "0px" }}
      className={`relative hidden h-full shrink-0 flex-col overflow-hidden bg-sidebar lg:flex ${
        isResizing
          ? "transition-none select-none"
          : "transition-[width,opacity,transform] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)]"
      } ${
        open
          ? "translate-x-0 border-r border-border-subtle opacity-100"
          : "pointer-events-none -translate-x-3 border-r-0 opacity-0"
      }`}
    >
      <div className="flex h-full w-full flex-col">
        {/* Project Header Row (1:1 Frame.io Wave Tile + Name + Members + Switcher Chevron) */}
        <div className="flex items-center justify-between gap-2 px-3.5 pb-3 pt-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="brand-gradient-tile relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg">
              <svg
                viewBox="0 0 36 36"
                fill="none"
                aria-hidden="true"
                className="h-full w-full"
              >
                <path
                  d="M-4 22C4 16 14 26 24 18C30 13 35 15 40 12V40H-4V22Z"
                  fill="currentColor"
                  className="text-cta-ink/20"
                />
                <path
                  d="M-4 28C6 22 18 31 28 23C34 18 37 20 40 18V40H-4V28Z"
                  fill="currentColor"
                  className="text-cta-ink/15"
                />
              </svg>
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-semibold leading-tight text-text-primary">
                {project.name}
              </p>
              <p className="mt-0.5 text-[11.5px] text-text-secondary">
                {memberCount === 1 ? "1 Member" : `${memberCount} Members`}
              </p>
            </div>
          </div>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-text-muted" />
        </div>

        {/* Primary Navigation Tree */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-1.5">
          <div className="space-y-0.5">
            {/* Assets Row */}
            <div
              className={`group flex items-center justify-between rounded-lg px-2 py-2 text-[13px] font-medium transition-colors ${
                !showDeleted && !showShareLinks && selectedFolderId === null
                  ? "bg-surface-hover text-text-primary"
                  : "text-text-secondary hover:bg-surface hover:text-text-primary"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onSelectFolder(null);
                  setAssetsExpanded((prev) => !prev);
                }}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                {assetsExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                )}
                <Images className="h-4 w-4 shrink-0 text-text-secondary" />
                <span className="truncate">Assets</span>
              </button>

              {onCreateFolder ? (
                <button
                  type="button"
                  onClick={onCreateFolder}
                  aria-label="New folder"
                  title="New folder"
                  className="rounded p-0.5 text-text-muted transition-colors hover:bg-canvas hover:text-text-primary"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            {/* Nested Project Folders */}
            {assetsExpanded && project.folders.length > 0 ? (
              <div className="ml-5 space-y-0.5 border-l border-border-subtle pl-2">
                {project.folders.map((folder) => {
                  const active =
                    !showDeleted &&
                    !showShareLinks &&
                    selectedFolderId === folder.id;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => onSelectFolder(folder.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[13px] transition-colors ${
                        active
                          ? "bg-surface-hover font-medium text-text-primary"
                          : "text-text-secondary hover:bg-surface hover:text-text-primary"
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Folder className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                        <span className="truncate">{folder.name}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            {/* Collections Row */}
            <button
              type="button"
              onClick={() => setCollectionsExpanded((prev) => !prev)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[13px] font-medium text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
            >
              {collectionsExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-text-muted" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-muted" />
              )}
              <LayoutGrid className="h-4 w-4 shrink-0 text-text-secondary" />
              <span>Collections</span>
            </button>

            {collectionsExpanded ? (
              <p className="px-8 py-1 text-[11.5px] text-text-muted">
                No smart collections yet
              </p>
            ) : null}

            {/* Recently Deleted Row */}
            <button
              type="button"
              onClick={onSelectDeleted}
              className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 pl-7 text-[13px] font-medium transition-colors ${
                showDeleted
                  ? "bg-surface-hover text-text-primary"
                  : "text-text-secondary hover:bg-surface hover:text-text-primary"
              }`}
            >
              <Trash2 className="h-4 w-4 shrink-0 text-text-secondary" />
              <span>Recently Deleted</span>
            </button>
          </div>
        </nav>

        {/* Share Links Lower Section (1:1 Frame.io Stacked Deck Icon) */}
        <div className="border-t border-border-subtle px-3.5 pb-5 pt-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[12px] font-medium text-text-secondary">
              Share Links
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSelectShareLinks?.()}
                aria-label="Filter share links"
                className="rounded p-1 text-text-muted transition-colors hover:bg-surface hover:text-text-primary"
              >
                <ListFilter className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onOpenShareModal}
                aria-label="Create review link"
                title="Create Share Link"
                className="rounded p-1 text-text-muted transition-colors hover:bg-surface hover:text-text-primary"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectShareLinks?.()}
            className={`group flex w-full items-center gap-3 rounded-lg p-1.5 text-left transition-colors ${
              showShareLinks
                ? "bg-surface-hover text-text-primary"
                : "text-text-primary hover:bg-surface"
            }`}
          >
            {/* Iconic Stacked-Card Deck Badge */}
            <div className="relative flex h-8 w-11 shrink-0 items-center">
              <span className="absolute right-0 top-1 h-6 w-8 rounded-md border border-border-subtle bg-surface/60" />
              <span className="absolute right-1 top-0.5 h-7 w-8 rounded-md border border-border-subtle bg-surface" />
              <span className="relative z-10 flex h-8 w-9 items-center justify-center rounded-md border border-border-strong bg-surface-hover text-text-primary shadow-sm">
                <List className="h-3.5 w-3.5" />
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-text-primary">
                All Share Links
              </p>
              {shareLinkCount > 0 ? (
                <p className="text-[11px] tabular-nums text-text-muted">
                  {shareLinkCount} active
                </p>
              ) : null}
            </div>
          </button>
        </div>

        {/* Live Storage Quota Bar */}
        <div className="border-t border-border-subtle px-3.5 py-3">
          <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
            <span className="text-text-muted">Storage</span>
            <span className="font-medium tabular-nums text-text-secondary">
              {formatBytes(storageUsedBytes)} / {formatBytes(storageQuotaBytes)}
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-surface">
            <div
              className="progress-gradient h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(
                    storageUsedBytes > 0 ? 2 : 0,
                    (storageUsedBytes / Math.max(1, storageQuotaBytes)) * 100
                  )
                )}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Frame.io-Style Draggable Resize Handle with Glowing Pill Indicator */}
      {open && onWidthChange ? (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize project sidebar"
          onPointerDown={handleResizePointerDown}
          className="group/resize absolute inset-y-0 right-0 z-20 flex w-2 cursor-col-resize items-center justify-end"
        >
          <span
            className={`h-14 w-1 rounded-full transition-all duration-150 ${
              isResizing
                ? "bg-cta opacity-100"
                : "bg-cta/80 opacity-0 group-hover/resize:opacity-100"
            }`}
          />
        </div>
      ) : null}
    </aside>
  );
}
