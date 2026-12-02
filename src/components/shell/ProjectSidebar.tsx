"use client";

import Link from "next/link";
import { Folder, Layers, Link2, Plus, Trash2 } from "lucide-react";
import type { MockProject } from "@/lib/mock/data";

interface ProjectSidebarProps {
  project: MockProject;
  open: boolean;
  selectedFolderId: string | null;
  showDeleted: boolean;
  onSelectFolder: (folderId: string | null) => void;
  onSelectDeleted: () => void;
  onOpenShareModal: () => void;
}

export function ProjectSidebar({
  project,
  open,
  selectedFolderId,
  showDeleted,
  onSelectFolder,
  onSelectDeleted,
  onOpenShareModal,
}: ProjectSidebarProps) {
  if (!open) return null;

  return (
    <aside
      aria-label="Project drawer"
      className="hidden h-full w-[224px] shrink-0 flex-col border-r border-border-subtle bg-sidebar lg:flex"
    >
      <nav className="flex-1 overflow-y-auto px-3 py-3.5">
        <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-widest text-text-muted">
          Deck
        </p>

        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => onSelectFolder(null)}
            className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
              !showDeleted && selectedFolderId === null
                ? "bg-accent-soft text-accent"
                : "text-text-secondary hover:bg-surface hover:text-text-primary"
            }`}
          >
            <span className="flex items-center gap-2">
              <Layers className="h-3.5 w-3.5" />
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
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[12px] transition-colors ${
                  active
                    ? "bg-accent-soft font-medium text-accent"
                    : "text-text-secondary hover:bg-surface hover:text-text-primary"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <Folder className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{folder.name}</span>
                </span>
                <span className="font-mono text-[11px] text-text-muted">
                  {folder.assetCount}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onSelectDeleted}
            className={`mt-2 flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[12px] transition-colors ${
              showDeleted
                ? "bg-surface-hover font-medium text-text-primary"
                : "text-text-secondary hover:bg-surface hover:text-text-primary"
            }`}
          >
            <Trash2 className="h-3.5 w-3.5 text-text-muted" />
            Recently Deleted
          </button>
        </div>

        {/* Share Links */}
        <div className="mt-6 border-t border-border-subtle pt-4">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">
              Review Links
            </span>
            <button
              type="button"
              onClick={onOpenShareModal}
              aria-label="Create review link"
              className="rounded p-0.5 text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <Link
            href="/s/demo-mythos-review"
            className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[12px] text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
          >
            <Link2 className="h-3.5 w-3.5 text-accent" />
            <span className="truncate">Client Review Demo</span>
          </Link>
        </div>
      </nav>

      {/* Proxy Storage Meter */}
      <div className="border-t border-border-subtle px-3.5 py-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="text-text-secondary">Proxy Quota</span>
          <span className="font-mono text-text-primary">0.84 / 10 GB</span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-surface">
          <div className="h-full w-[8.4%] rounded-full bg-accent" />
        </div>
      </div>
    </aside>
  );
}
