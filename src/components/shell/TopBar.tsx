"use client";

import Link from "next/link";
import {
  Clapperboard,
  PanelLeft,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
} from "lucide-react";
import { BRAND } from "@/lib/brand";
import type { ReviewStatus } from "@/lib/mock/data";

interface TopBarProps {
  projectName: string;
  folderName: string | null;
  sidebarOpen: boolean;
  searchQuery: string;
  statusFilter: ReviewStatus | "all";
  sortBy: "newest" | "title" | "comments";
  onToggleSidebar: () => void;
  onSearchChange: (q: string) => void;
  onStatusFilterChange: (status: ReviewStatus | "all") => void;
  onSortChange: (sort: "newest" | "title" | "comments") => void;
  onOpenUploadModal?: () => void;
  onOpenShareModal: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

const STATUS_TABS: Array<{ value: ReviewStatus | "all"; label: string }> = [
  { value: "all", label: "All Clips" },
  { value: "needs_review", label: "Needs Review" },
  { value: "in_progress", label: "In Progress" },
  { value: "revisions", label: "Revisions" },
  { value: "approved", label: "Approved" },
];

export function TopBar({
  projectName,
  folderName,
  sidebarOpen,
  searchQuery,
  statusFilter,
  sortBy,
  onToggleSidebar,
  onSearchChange,
  onStatusFilterChange,
  onSortChange,
  onOpenUploadModal,
  onOpenShareModal,
  searchInputRef,
}: TopBarProps) {
  return (
    <header className="shrink-0 border-b border-border-subtle bg-sidebar">
      {/* Unified Studio Header */}
      <div className="flex h-13 items-center justify-between gap-4 border-b border-border-subtle px-4">
        {/* Left: Brand + Sidebar Toggle + Project */}
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/projects/mythos-feedback"
            className="flex items-center gap-2 rounded-md pr-1 text-text-primary transition-opacity hover:opacity-90"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-cta text-cta-ink">
              <Clapperboard className="h-4 w-4" />
            </span>
            <span className="text-[13px] font-bold tracking-tight">
              {BRAND.name}
            </span>
          </Link>

          <span className="h-4 w-px bg-border-strong" />

          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            aria-pressed={sidebarOpen}
            className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <nav
            aria-label="Breadcrumb"
            className="flex min-w-0 items-center gap-1.5 text-[13px]"
          >
            <span className="truncate font-medium text-text-primary">
              {projectName}
            </span>
            {folderName ? (
              <>
                <span className="text-text-muted">/</span>
                <span className="truncate text-text-secondary">
                  {folderName}
                </span>
              </>
            ) : null}
          </nav>
        </div>

        {/* Center: Command Search */}
        <div className="relative hidden w-full max-w-sm md:block">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search clips in deck..."
            aria-label="Search assets"
            className="h-8 w-full rounded-md border border-border-subtle bg-canvas pl-8 pr-3 text-[12px] text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>

        {/* Right: Actions + User */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenUploadModal}
            className="flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-2.5 text-[12px] font-medium text-text-primary transition-colors hover:bg-surface-hover"
          >
            <Plus className="h-3.5 w-3.5 text-text-secondary" />
            <span className="hidden sm:inline">Upload</span>
          </button>

          <button
            type="button"
            onClick={onOpenShareModal}
            className="flex h-8 items-center gap-1.5 rounded-md bg-cta px-3 text-[12px] font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share
          </button>

          <div
            title="Aagaman Mythos (Owner)"
            className="ml-1 flex h-8 w-8 items-center justify-center rounded-full border border-border-strong bg-surface font-mono text-[11px] font-semibold text-text-primary"
          >
            AM
          </div>
        </div>
      </div>

      {/* Linear-style Status Filter & Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-canvas px-4 py-2">
        <div
          role="tablist"
          aria-label="Filter clips by status"
          className="flex flex-wrap items-center gap-1"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onStatusFilterChange(tab.value)}
                className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                  active
                    ? "bg-surface-hover text-text-primary ring-1 ring-border-strong"
                    : "text-text-secondary hover:bg-surface hover:text-text-primary"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 py-1 text-[12px] text-text-secondary">
          <SlidersHorizontal className="h-3.5 w-3.5 text-text-muted" />
          <span>Sort</span>
          <select
            aria-label="Sort assets"
            value={sortBy}
            onChange={(e) =>
              onSortChange(e.target.value as "newest" | "title" | "comments")
            }
            className="bg-transparent font-medium text-text-primary focus:outline-none"
          >
            <option value="newest" className="bg-surface">
              Newest
            </option>
            <option value="title" className="bg-surface">
              Name
            </option>
            <option value="comments" className="bg-surface">
              Most Comments
            </option>
          </select>
        </label>
      </div>
    </header>
  );
}
