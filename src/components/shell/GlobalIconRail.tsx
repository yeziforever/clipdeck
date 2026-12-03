"use client";

import { useRouter } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Film,
  HelpCircle,
  Home,
  Loader2,
  LogOut,
  Search,
} from "lucide-react";

export interface ActivityNotification {
  id: string;
  actor: string;
  action: string;
  highlight?: string;
  clipTitle: string;
  timeLabel: string;
  href: string;
}

export interface RailUploadEntry {
  id: string;
  title: string;
  status: "uploading" | "completed" | "error";
  progress?: number;
  meta?: string;
  href?: string;
}

interface GlobalIconRailProps {
  notifications?: ActivityNotification[];
  uploadedItems?: RailUploadEntry[];
  userName?: string | null;
  activeUploadPct?: number | null;
  activeUploadEta?: string | null;
  onGoHome: () => void;
  onFocusSearch: () => void;
  onUploadClip: () => void;
  onOpenShortcuts: () => void;
  onEditDisplayName?: () => void;
  onSignOut?: () => void;
}

export function GlobalIconRail({
  uploadedItems = [],
  userName = null,
  activeUploadPct = null,
  activeUploadEta = null,
  onFocusSearch,
  onOpenShortcuts,
  onEditDisplayName,
  onSignOut,
}: GlobalIconRailProps) {
  const router = useRouter();
  const isUploading = activeUploadPct !== null;
  const userInitials = (userName ?? "")
    .trim()
    .split(/\s+/)
    .map((p) => p[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase() || "ME";
  return (
    <aside
      aria-label="Global navigation rail"
      className="relative hidden h-full w-12 shrink-0 flex-col items-center justify-between border-r border-border-subtle bg-media py-3 sm:flex"
    >
      {/* Subtle Bottom Ambient Glow (Frame.io-style restraint) */}
      <div
        aria-hidden="true"
        className="rail-ambient-glow pointer-events-none absolute inset-x-0 bottom-0 h-44"
      />
      {/* Top Icons: Home, Search, Uploads Activity */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={() => router.push("/?home=1")}
          aria-label="Go to ClipDeck Home"
          title="ClipDeck Home"
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
        >
          <Home className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          onClick={onFocusSearch}
          aria-label="Focus search"
          title="Search clips"
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
        >
          <Search className="h-[18px] w-[18px]" />
        </button>

        {/* Uploads Activity Popover (shows active & completed uploads) */}
        <DropdownMenu.Root>
          <div className="group/up relative flex flex-col items-center">
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                aria-label="View uploads"
                title={
                  isUploading
                    ? `Uploading ${Math.round(activeUploadPct)}%`
                    : "Uploads"
                }
                className={`relative flex h-9 w-9 cursor-pointer flex-col items-center justify-center rounded-lg transition-colors ${
                  isUploading
                    ? "bg-surface text-text-primary"
                    : "text-text-secondary hover:bg-surface hover:text-text-primary"
                }`}
              >
                <CloudUpload
                  className={`h-[18px] w-[18px] ${
                    isUploading ? "animate-pulse text-accent" : ""
                  }`}
                />
                {isUploading ? (
                  <span className="mt-1 h-[2px] w-5 overflow-hidden rounded-full bg-border-strong">
                    <span
                      className="progress-gradient block h-full transition-[width] duration-200"
                      style={{
                        width: `${Math.min(100, Math.max(4, activeUploadPct))}%`,
                      }}
                    />
                  </span>
                ) : null}
              </button>
            </DropdownMenu.Trigger>

            {/* Left-Rail Uploads Speech-Bubble Tooltip */}
            <div
              role="status"
              className={`pointer-events-none absolute left-full top-1/2 z-40 ml-3 -translate-y-1/2 whitespace-nowrap rounded-xl border border-border-strong bg-sidebar px-3.5 py-2 text-center shadow-2xl transition-all duration-150 ${
                isUploading
                  ? "opacity-100 group-hover/up:scale-100"
                  : "scale-95 opacity-0 group-hover/up:scale-100 group-hover/up:opacity-100"
              }`}
            >
              <span className="absolute -left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border-b border-l border-border-strong bg-sidebar" />
              <p className="relative text-xs font-semibold text-text-primary">
                Uploads
              </p>
              <p className="relative mt-0.5 text-[11px] tabular-nums text-text-secondary">
                {isUploading
                  ? `${Math.round(activeUploadPct)}%${activeUploadEta ? ` • ${activeUploadEta}` : ""}`
                  : uploadedItems.length > 0
                    ? `${uploadedItems.length} uploaded`
                    : "View uploads"}
              </p>
            </div>
          </div>

          <DropdownMenu.Portal>
            <DropdownMenu.Content
              side="right"
              align="start"
              sideOffset={10}
              className="animate-menu-in z-50 w-[290px] rounded-xl border border-border-strong bg-surface p-2.5 shadow-2xl"
            >
              <div className="mb-2 flex items-center justify-between px-1">
                <p className="text-xs font-semibold text-text-primary">
                  Uploaded Clips
                </p>
                <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-text-secondary">
                  {uploadedItems.length}
                </span>
              </div>

              {uploadedItems.length === 0 ? (
                <div className="rounded-lg bg-sidebar px-3 py-5 text-center text-xs text-text-muted">
                  No uploads in this deck yet.
                </div>
              ) : (
                <div className="max-h-72 space-y-1.5 overflow-y-auto">
                  {uploadedItems.map((item) => (
                    <DropdownMenu.Item
                      key={item.id}
                      onSelect={() => {
                        if (item.href) router.push(item.href);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-lg bg-sidebar px-2.5 py-2 text-xs outline-none transition-colors ${
                        item.href
                          ? "cursor-pointer hover:bg-surface-hover focus:bg-surface-hover"
                          : "cursor-default"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {item.status === "uploading" ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-accent" />
                        ) : item.status === "error" ? (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-danger-fg" />
                        ) : item.href ? (
                          <Film className="h-3.5 w-3.5 shrink-0 text-accent" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-status-approved-fg" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-medium text-text-primary">
                            {item.title}
                          </p>
                          {item.meta ? (
                            <p className="truncate text-[11px] tabular-nums text-text-muted">
                              {item.meta}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      {item.status === "uploading" &&
                      typeof item.progress === "number" ? (
                        <span className="shrink-0 text-[11px] font-semibold tabular-nums text-accent">
                          {Math.round(item.progress)}%
                        </span>
                      ) : null}
                    </DropdownMenu.Item>
                  ))}
                </div>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      {/* Bottom Icons: Help/Shortcuts + Gradient Account Badge */}
      <div className="relative z-10 flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenShortcuts}
          aria-label="Rail keyboard shortcuts"
          title="Keyboard Shortcuts"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
        >
          <HelpCircle className="h-[18px] w-[18px]" />
        </button>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              aria-label="Rail account menu"
              title={userName ?? "Account"}
              className="brand-gradient-tile flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-xs font-bold text-cta-ink transition-transform hover:scale-105"
            >
              {userInitials}
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              side="right"
              align="end"
              sideOffset={10}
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
    </aside>
  );
}
