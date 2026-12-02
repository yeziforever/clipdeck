"use client";

import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Bell,
  ChevronRight,
  CloudUpload,
  HelpCircle,
  Home,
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

interface GlobalIconRailProps {
  notifications: ActivityNotification[];
  onGoHome: () => void;
  onFocusSearch: () => void;
  onUploadClip: () => void;
  onOpenShortcuts: () => void;
  onSignOut?: () => void;
}

export function GlobalIconRail({
  notifications,
  onGoHome,
  onFocusSearch,
  onUploadClip,
  onOpenShortcuts,
  onSignOut,
}: GlobalIconRailProps) {
  return (
    <aside
      aria-label="Global navigation rail"
      className="hidden h-full w-12 shrink-0 flex-col items-center justify-between border-r border-border-subtle bg-media py-3 sm:flex"
    >
      {/* Top Icons: Home, Search, Notifications, Upload */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="All clips home"
          title="Home (All Clips)"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
        >
          <Home className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          onClick={onFocusSearch}
          aria-label="Focus search"
          title="Search clips"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
        >
          <Search className="h-[18px] w-[18px]" />
        </button>

        {/* Clickable Notifications Popover */}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              aria-label="Rail notifications"
              title="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
            >
              <Bell className="h-[18px] w-[18px]" />
              {notifications.length > 0 ? (
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-accent" />
              ) : null}
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              side="right"
              align="start"
              sideOffset={10}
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
                <div className="space-y-1.5">
                  {notifications.map((item) => (
                    <DropdownMenu.Item key={item.id} asChild>
                      <Link
                        href={item.href}
                        className="group flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-sidebar p-2.5 text-xs outline-none transition-colors hover:bg-surface-hover focus:bg-surface-hover"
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
                          <p className="mt-0.5 truncate text-[11px] text-text-muted">
                            {item.clipTitle} · {item.timeLabel}
                          </p>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-text-primary" />
                      </Link>
                    </DropdownMenu.Item>
                  ))}
                </div>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        <button
          type="button"
          onClick={onUploadClip}
          aria-label="Quick upload clip"
          title="Upload Clip"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
        >
          <CloudUpload className="h-[18px] w-[18px]" />
        </button>
      </div>

      {/* Bottom Icons: Help/Shortcuts + Account Badge */}
      <div className="flex flex-col items-center gap-2.5">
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
              title="Account"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-cta text-xs font-bold text-cta-ink shadow-sm transition-transform hover:scale-105"
            >
              AM
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              side="right"
              align="end"
              sideOffset={10}
              className="animate-menu-in z-50 min-w-[164px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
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
    </aside>
  );
}
