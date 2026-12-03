"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  HelpCircle,
  LayoutGrid,
  List,
  LogOut,
  PanelLeft,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { BRAND } from "@/lib/brand";
import type { ReviewStatus } from "@/lib/mock/data";
import { ClipDeckLogo } from "./ClipDeckLogo";
import type { ActivityNotification } from "./GlobalIconRail";

export interface ProjectSummaryOption {
  id: string;
  name: string;
}

export interface GridAppearance {
  layout: "grid" | "list";
  size: "sm" | "md" | "lg";
}

export interface VisibleCardFields {
  status: boolean;
  meta: boolean;
  aspect: boolean;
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
  appearance?: GridAppearance;
  visibleFields?: VisibleCardFields;
  notifications?: ActivityNotification[];
  userName?: string | null;
  shortcutsOpen?: boolean;
  onShortcutsOpenChange?: (open: boolean) => void;
  onToggleSidebar: () => void;
  onSelectProject?: (projectId: string) => void;
  onCreateProject?: () => void;
  onEditDisplayName?: () => void;
  onSignOut?: () => void;
  onSearchChange: (q: string) => void;
  onStatusFilterChange: (status: ReviewStatus | "all") => void;
  onSortChange: (sort: "newest" | "title" | "comments") => void;
  onAppearanceChange?: (next: GridAppearance) => void;
  onVisibleFieldsChange?: (next: VisibleCardFields) => void;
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
  appearance = { layout: "grid", size: "md" },
  visibleFields = { status: true, meta: true, aspect: true },
  notifications = [],
  userName = null,
  shortcutsOpen: controlledShortcutsOpen,
  onShortcutsOpenChange,
  onToggleSidebar,
  onSelectProject,
  onCreateProject,
  onEditDisplayName,
  onSignOut,
  onSearchChange,
  onStatusFilterChange,
  onSortChange,
  onAppearanceChange,
  onVisibleFieldsChange,
  onOpenUploadModal,
  onOpenShareModal,
  searchInputRef,
}: TopBarProps) {
  const router = useRouter();
  const userInitials = (userName ?? "")
    .trim()
    .split(/\s+/)
    .map((p) => p[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase() || "ME";
  const [localShortcutsOpen, setLocalShortcutsOpen] = useState(false);
  const shortcutsOpen = controlledShortcutsOpen ?? localShortcutsOpen;
  const setShortcutsOpen = onShortcutsOpenChange ?? setLocalShortcutsOpen;
  const visibleFieldCount = [
    visibleFields.status,
    visibleFields.meta,
    visibleFields.aspect,
  ].filter(Boolean).length;
  return (
    <header className="shrink-0 border-b border-border-subtle bg-sidebar">
      {/* Unified Studio Header */}
      <div className="flex h-14 items-center justify-between gap-4 border-b border-border-subtle px-4">
        {/* Left: Brand + Sidebar Toggle + Project */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => router.push("/?home=1")}
            className="flex cursor-pointer items-center gap-2 rounded-md pr-1 text-text-primary transition-opacity hover:opacity-90"
          >
            <ClipDeckLogo />
            <span className="text-[14px] font-bold tracking-tight">
              {BRAND.name}
            </span>
          </button>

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
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 font-medium text-text-primary transition-colors hover:bg-surface-hover"
                  >
                    <span>{projectName}</span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="start"
                    sideOffset={6}
                    className="animate-menu-in z-50 min-w-[240px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
                  >
                    {projects.map((p) => (
                      <DropdownMenu.Item
                        key={p.id}
                        onSelect={() => onSelectProject?.(p.id)}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover ${
                          p.id === currentProjectId ? "font-semibold" : ""
                        }`}
                      >
                        <span className="truncate">{p.name}</span>
                        {p.id === currentProjectId ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-text-primary" />
                        ) : null}
                      </DropdownMenu.Item>
                    ))}
                    {onCreateProject ? (
                      <>
                        <DropdownMenu.Separator className="my-1 h-px bg-border-subtle" />
                        <DropdownMenu.Item
                          onSelect={onCreateProject}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-text-primary outline-none hover:bg-surface-hover"
                        >
                          <FolderPlus className="h-3.5 w-3.5 text-text-secondary" />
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
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-cta px-3.5 text-[13px] font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Upload</span>
          </button>

          <button
            type="button"
            onClick={onOpenShareModal}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 text-[13px] font-medium text-text-primary transition-colors hover:bg-surface-hover"
          >
            <Share2 className="h-4 w-4 text-text-secondary" />
            Share
          </button>

          {/* Notifications Popover */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                aria-label="Notifications"
                title="Activity & Notifications"
                className="relative flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 ? (
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" />
                ) : null}
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="animate-menu-in z-50 w-[300px] rounded-xl border border-border-strong bg-surface p-2.5 shadow-2xl"
              >
                <div className="mb-2 flex items-center justify-between px-1">
                  <p className="text-xs font-semibold text-text-primary">
                    Recent Activity
                  </p>
                  <span className="text-[11px] tabular-nums text-text-muted">
                    {notifications.length}
                  </span>
                </div>
                {notifications.length === 0 ? (
                  <p className="rounded-lg bg-sidebar px-3 py-4 text-center text-xs text-text-muted">
                    No recent activity yet.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {notifications.map((item) => (
                      <DropdownMenu.Item
                        key={item.id}
                        onSelect={() => router.push(item.href)}
                        className="group flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-sidebar p-2.5 outline-none transition-colors hover:bg-surface-hover focus:bg-surface-hover"
                      >
                        <div className="min-w-0">
                          <p className="leading-snug text-text-primary">
                            <strong>{item.actor}</strong> {item.action}{" "}
                            {item.highlight ? (
                              <span className="font-semibold tabular-nums text-accent">
                                {item.highlight}
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 truncate text-[11.5px] text-text-secondary">
                            {item.clipTitle} · {item.timeLabel}
                          </p>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-text-primary" />
                      </DropdownMenu.Item>
                    ))}
                  </div>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Keyboard Shortcuts Help */}
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts"
            className="flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                aria-label="Account menu"
                title={userName ?? "Account"}
                className="ml-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border-strong bg-surface font-mono text-[11px] font-semibold text-text-primary transition-colors hover:bg-surface-hover"
              >
                {userInitials}
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="animate-menu-in z-50 min-w-[180px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
              >
                {userName ? (
                  <div className="mb-1 border-b border-border-subtle px-2.5 py-1.5">
                    <p className="truncate text-xs font-semibold text-text-primary">
                      {userName}
                    </p>
                  </div>
                ) : null}
                {onEditDisplayName ? (
                  <DropdownMenu.Item
                    onSelect={onEditDisplayName}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                  >
                    Edit Display Name
                  </DropdownMenu.Item>
                ) : null}
                <DropdownMenu.Item
                  onSelect={() => router.push("/login")}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                >
                  Switch Account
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

        <div className="flex flex-wrap items-center gap-2">
          {/* Appearance (Grid/List + Card Size) */}
          {onAppearanceChange ? (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  aria-label="Appearance settings"
                  className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-[13px] text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
                >
                  {appearance.layout === "list" ? (
                    <List className="h-3.5 w-3.5 text-text-muted" />
                  ) : (
                    <LayoutGrid className="h-3.5 w-3.5 text-text-muted" />
                  )}
                  <span>Appearance</span>
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={6}
                  className="animate-menu-in z-50 w-[210px] space-y-2.5 rounded-xl border border-border-strong bg-surface p-3 shadow-2xl"
                >
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      Layout
                    </p>
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-canvas p-1 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          onAppearanceChange({ ...appearance, layout: "grid" })
                        }
                        className={`inline-flex items-center justify-center gap-1 rounded py-1 font-medium ${
                          appearance.layout === "grid"
                            ? "bg-surface-hover text-text-primary"
                            : "text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        <LayoutGrid className="h-3 w-3" />
                        Grid
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAppearanceChange({ ...appearance, layout: "list" })
                        }
                        className={`inline-flex items-center justify-center gap-1 rounded py-1 font-medium ${
                          appearance.layout === "list"
                            ? "bg-surface-hover text-text-primary"
                            : "text-text-secondary hover:text-text-primary"
                        }`}
                      >
                        <List className="h-3 w-3" />
                        List
                      </button>
                    </div>
                  </div>

                  {appearance.layout === "grid" ? (
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                        Card Size
                      </p>
                      <div className="grid grid-cols-3 gap-1 rounded-lg bg-canvas p-1 text-xs">
                        {(
                          [
                            { id: "sm", label: "Small" },
                            { id: "md", label: "Medium" },
                            { id: "lg", label: "Large" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onAppearanceChange({
                                ...appearance,
                                size: opt.id,
                              })
                            }
                            className={`rounded py-1 font-medium ${
                              appearance.size === opt.id
                                ? "bg-surface-hover text-text-primary"
                                : "text-text-secondary hover:text-text-primary"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : null}

          {/* Fields Visibility */}
          {onVisibleFieldsChange ? (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  aria-label="Visible card fields"
                  className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-[13px] text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
                >
                  <Sparkles className="h-3.5 w-3.5 text-text-muted" />
                  <span>Fields</span>
                  <span className="font-mono text-[11px] text-accent">
                    {visibleFieldCount}
                  </span>
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={6}
                  className="animate-menu-in z-50 min-w-[180px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
                >
                  {(
                    [
                      { key: "status", label: "Review Status" },
                      { key: "meta", label: "Uploader & Date" },
                      { key: "aspect", label: "Aspect Ratio Tag" },
                    ] as const
                  ).map(({ key, label }) => (
                    <DropdownMenu.Item
                      key={key}
                      onSelect={(e) => {
                        e.preventDefault();
                        onVisibleFieldsChange({
                          ...visibleFields,
                          [key]: !visibleFields[key],
                        });
                      }}
                      className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                    >
                      <span>{label}</span>
                      {visibleFields[key] ? (
                        <Check className="h-3.5 w-3.5 text-accent" />
                      ) : null}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : null}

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
      </div>

      {/* Keyboard Shortcuts Dialog */}
      <Dialog.Root open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="animate-overlay-in fixed inset-0 z-50 bg-canvas/80 backdrop-blur-xs" />
          <Dialog.Content className="animate-dialog-in fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-strong bg-sidebar p-5 shadow-2xl focus:outline-none">
            <div className="mb-3 flex items-center justify-between">
              <Dialog.Title className="text-sm font-semibold text-text-primary">
                Keyboard Shortcuts
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close shortcuts dialog"
                  className="rounded-md p-1 text-text-secondary hover:bg-surface hover:text-text-primary"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ["Space", "Play / Pause"],
                ["← / →", "Step -1 / +1 frame (Shift: ±10f)"],
                ["J / K / L", "Shuttle reverse / pause / forward"],
                ["I / O", "Set Loop In / Out range"],
                ["M", "Mute / Unmute"],
                ["F", "Toggle Fullscreen"],
              ].map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-md bg-surface px-3 py-1.5"
                >
                  <span className="text-text-secondary">{desc}</span>
                  <kbd className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  );
}
