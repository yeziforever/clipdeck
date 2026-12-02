"use client";

import Link from "next/link";
import { Folder, Layers, Link2, Plus, Trash2 } from "lucide-react";
import type { MockProject } from "@/lib/mock/data";

interface ProjectSidebarProps {
  project: MockProject;
  open: boolean;
  selectedFolderId: string | null;
  showDeleted: boolean;
  showShareLinks?: boolean;
  shareLinkCount?: number;
  onSelectFolder: (folderId: string | null) => void;
  onSelectDeleted: () => void;
  onSelectShareLinks?: () => void;
  onOpenShareModal: () => void;
}

export function ProjectSidebar({
  project,
  open,
  selectedFolderId,
  showDeleted,
  showShareLinks = false,
  shareLinkCount = 0,
  onSelectFolder,
  onSelectDeleted,
  onSelectShareLinks,
  onOpenShareModal,
}: ProjectSidebarProps) {
  return (
    <aside
      aria-label="Project drawer"
      aria-hidden={!open}
      className={`hidden h-full shrink-0 flex-col overflow-hidden bg-sidebar transition-[width,opacity,transform] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] lg:flex ${
        open
          ? "w-[244px] translate-x-0 border-r border-border-subtle opacity-100"
          : "pointer-events-none w-0 -translate-x-3 border-r-0 opacity-0"
      }`}
    >
      <div className="flex h-full w-[244px] flex-col">
      {/* Project Header Tile with Subtle Cobalt-Sky Gradient */}
      <div className="flex items-center gap-2.5 border-b border-border-subtle px-3.5 py-3.5">
        <div className="brand-gradient-tile flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-cta-ink">
          {project.name.slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-text-primary">
            {project.name}
          </p>
          <p className="text-[11px] text-text-muted">Studio Workspace</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3.5">
        <p className="mb-2.5 px-2.5 text-[11px] font-semibold uppercase tracking-widest text-text-muted">
          Deck
        </p>

        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onSelectFolder(null)}
            className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${
              !showDeleted && selectedFolderId === null
                ? "bg-accent-soft text-accent"
                : "text-text-secondary hover:bg-surface hover:text-text-primary"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Layers className="h-4 w-4" />
              All Clips
            </span>
          </button>

          {project.folders.map((folder) => {
            const active = !showDeleted && selectedFolderId === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => onSelectFolder(folder.id)}
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] transition-colors ${
                  active
                    ? "bg-accent-soft font-medium text-accent"
                    : "text-text-secondary hover:bg-surface hover:text-text-primary"
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Folder className="h-4 w-4 shrink-0" />
                  <span className="truncate">{folder.name}</span>
                </span>
                <span className="font-mono text-[12px] text-text-muted">
                  {folder.assetCount}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onSelectDeleted}
            className={`mt-2 flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition-colors ${
              showDeleted
                ? "bg-surface-hover font-medium text-text-primary"
                : "text-text-secondary hover:bg-surface hover:text-text-primary"
            }`}
          >
            <Trash2 className="h-4 w-4 text-text-muted" />
            Recently Deleted
          </button>
        </div>

        {/* Share Links */}
        <div className="mt-6 border-t border-border-subtle pt-4">
          <div className="mb-2.5 flex items-center justify-between px-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-widest text-text-muted">
              Review Links
            </span>
            <button
              type="button"
              onClick={onOpenShareModal}
              aria-label="Create review link"
              className="rounded p-1 text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectShareLinks?.()}
            className={`mb-1 flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] transition-colors ${
              showShareLinks
                ? "bg-accent-soft font-medium text-accent"
                : "text-text-secondary hover:bg-surface hover:text-text-primary"
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Link2 className="h-4 w-4 shrink-0 text-accent" />
              <span className="truncate">All Share Links</span>
            </span>
            <span className="text-[12px] tabular-nums text-text-muted">
              {shareLinkCount}
            </span>
          </button>

          <Link
            href="/s/demo-mythos-review"
            className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
          >
            <Link2 className="h-4 w-4 text-text-muted" />
            <span className="truncate">Client Review Demo</span>
          </Link>
        </div>
      </nav>

      {/* Proxy Storage Meter */}
      <div className="border-t border-border-subtle px-4 py-3.5">
        <div className="mb-2 flex items-center justify-between text-[12px]">
          <span className="text-text-secondary">Proxy Quota</span>
          <span className="font-medium tabular-nums text-text-primary">0.84 / 10 GB</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
          <div className="progress-gradient h-full w-[8.4%] rounded-full" />
        </div>
      </div>
      </div>
    </aside>
  );
}
