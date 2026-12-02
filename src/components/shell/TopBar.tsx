"use client";

import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ChevronDown,
  Clapperboard,
  FolderPlus,
  LogOut,
  PanelLeft,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
} from "lucide-react";
import { BRAND } from "@/lib/brand";
import type { ReviewStatus } from "@/lib/mock/data";

export interface ProjectSummaryOption {
  id: string;
  name: string;
}

interface TopBarProps {
  projectName: string;
  projects?: ProjectSummaryOption[];
  currentProjectId?: string;
  folderName: string | null;
  sidebarOpen: boolean;
  searchQuery: string;
  statusFilter: ReviewStatus | "all";
  sortBy: "newest" | "title" | "comments";
  onToggleSidebar: () => void;
  onSelectProject?: (projectId: string) => void;
  onCreateProject?: () => void;
  onSignOut?: () => void;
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
  projects = [],
  currentProjectId,
  folderName,
  sidebarOpen,
  searchQuery,
  statusFilter,
  sortBy,
  onToggleSidebar,
  onSelectProject,
  onCreateProject,
  onSignOut,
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
      <div className="flex h-14 items-center justify-between gap-4 border-b border-border-subtle px-4">
        {/* Left: Brand + Sidebar Toggle + Project */}
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/projects/mythos-feedback"
            className="flex items-center gap-2 rounded-md pr-1 text-text-primary transition-opacity hover:opacity-90"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-cta text-cta-ink">
              <Clapperboard className="h-4 w-4" />
            </span>
            <span className="text-[14px] font-bold tracking-tight">
              {BRAND.name}
            </span>
          </Link>

          <span className="h-4 w-px bg-border-strong" />

          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            aria-pressed={sidebarOpen}
            className="flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <nav
            aria-label="Breadcrumb"
            className="flex min-w-0 items-center gap-1.5 text-[14px]"
          >
            {projects.length > 0 || onCreateProject ? (
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    className="inline-flex max-w-[220px] items-center gap-1.5 rounded-md px-2 py-1 font-medium text-text-primary transition-colors hover:bg-surface-hover"
                  >
                    <span className="truncate">{projectName}</span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="start"
                    sideOffset={6}
                    className="z-50 min-w-[210px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
                  >
                    {projects.map((p) => (
                      <DropdownMenu.Item
                        key={p.id}
                        onSelect={() => onSelectProject?.(p.id)}
                        className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs outline-none hover:bg-surface-hover ${
                          p.id === currentProjectId
                            ? "font-semibold text-accent"
                            : "text-text-primary"
                        }`}
                      >
                        <span className="truncate">{p.name}</span>
                      </DropdownMenu.Item>
                    ))}
                    {onCreateProject ? (
                      <>
                        <DropdownMenu.Separator className="my-1 h-px bg-border-subtle" />
                        <DropdownMenu.Item
                          onSelect={onCreateProject}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-accent outline-none hover:bg-surface-hover"
                        >
                          <FolderPlus className="h-3.5 w-3.5" />
                          New Project
                        </DropdownMenu.Item>
                      </>
                    ) : null}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            ) : (
              <span className="truncate font-medium text-text-primary">
                {projectName}
              </span>
            )}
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
        <div className="relative hidden w-full max-w-md md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search clips in deck..."
            aria-label="Search assets"
            className="h-9 w-full rounded-md border border-border-subtle bg-canvas pl-9 pr-3 text-[13px] text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>

        {/* Right: Actions + User */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenUploadModal}
            className="flex h-9 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 text-[13px] font-medium text-text-primary transition-colors hover:bg-surface-hover"
          >
            <Plus className="h-4 w-4 text-text-secondary" />
            <span className="hidden sm:inline">Upload</span>
          </button>

          <button
            type="button"
            onClick={onOpenShareModal}
            className="flex h-9 items-center gap-1.5 rounded-md bg-cta px-3.5 text-[13px] font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
          >
            <Share2 className="h-4 w-4" />
            Share
          </button>

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                aria-label="Account menu"
                className="ml-1 flex h-8 w-8 items-center justify-center rounded-full border border-border-strong bg-surface font-mono text-[11px] font-semibold text-text-primary transition-colors hover:bg-surface-hover"
              >
                AM
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="z-50 min-w-[160px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
              >
                <DropdownMenu.Item asChild>
                  <Link
                    href="/login"
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                  >
                    Switch Account
                  </Link>
                </DropdownMenu.Item>
                {onSignOut ? (
                  <DropdownMenu.Item
                    onSelect={onSignOut}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-danger-fg outline-none hover:bg-danger-bg"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </DropdownMenu.Item>
                ) : null}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>

      {/* Linear-style Status Filter & Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-canvas px-4 py-2.5">
        <div
          role="tablist"
          aria-label="Filter clips by status"
          className="flex flex-wrap items-center gap-1.5"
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
                className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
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

        <label className="flex items-center gap-2 rounded-md border border-border-subtle bg-surface px-3 py-1.5 text-[13px] text-text-secondary">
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
