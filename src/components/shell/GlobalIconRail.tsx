"use client";

import { useRouter } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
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
  notifications?: ActivityNotification[];
  activeUploadPct?: number | null;
  activeUploadEta?: string | null;
  onGoHome: () => void;
  onFocusSearch: () => void;
  onUploadClip: () => void;
  onOpenShortcuts: () => void;
  onSignOut?: () => void;
}

export function GlobalIconRail({
  activeUploadPct = null,
  activeUploadEta = null,
  onGoHome,
  onFocusSearch,
  onUploadClip,
  onOpenShortcuts,
  onSignOut,
}: GlobalIconRailProps) {
  const router = useRouter();
  const isUploading = activeUploadPct !== null;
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

        {/* Upload Icon + Live Progress Underline + Frame.io Speech-Bubble Tooltip */}
        <div className="group/up relative flex flex-col items-center">
          <button
            type="button"
            onClick={onUploadClip}
            aria-label="Quick upload clip"
            title={
              isUploading
                ? `Uploading ${Math.round(activeUploadPct)}%`
                : "Upload Clip"
            }
            className={`relative flex h-9 w-9 flex-col items-center justify-center rounded-lg transition-colors ${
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

          {/* Left-Rail Uploads Speech-Bubble Tooltip (visible on hover or active upload) */}
          <div
            role="status"
            className={`pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-xl border border-border-strong bg-sidebar px-3.5 py-2 text-center shadow-2xl transition-all duration-150 ${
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
                : "Click to upload"}
            </p>
          </div>
        </div>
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
              title="Account"
              className="brand-gradient-tile flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-cta-ink transition-transform hover:scale-105"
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
