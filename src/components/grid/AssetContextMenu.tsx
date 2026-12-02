"use client";

import { useEffect } from "react";
import {
  Copy,
  Download,
  ExternalLink,
  Link2,
  Pencil,
  Share2,
  Trash2,
  Upload,
} from "lucide-react";
import type { MockAsset } from "@/lib/mock/data";

export interface CardContextMenuState {
  asset: MockAsset;
  x: number;
  y: number;
}

interface AssetContextMenuProps {
  state: CardContextMenuState | null;
  reviewHref: string;
  onClose: () => void;
  onCreateShareLink: (asset: MockAsset) => void;
  onDownload: (asset: MockAsset) => void;
  onUploadNewVersion: (asset: MockAsset) => void;
  onDuplicate: (asset: MockAsset) => void;
  onRename: (asset: MockAsset) => void;
  onDelete: (assetId: string) => void;
}

export function AssetContextMenu({
  state,
  reviewHref,
  onClose,
  onCreateShareLink,
  onDownload,
  onUploadNewVersion,
  onDuplicate,
  onRename,
  onDelete,
}: AssetContextMenuProps) {
  useEffect(() => {
    if (!state) return;
    const close = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [state, onClose]);

  if (!state) return null;

  const menuW = 216;
  const menuH = 336;
  const x =
    typeof window !== "undefined"
      ? Math.min(state.x, Math.max(8, window.innerWidth - menuW - 8))
      : state.x;
  const y =
    typeof window !== "undefined"
      ? Math.min(state.y, Math.max(8, window.innerHeight - menuH - 8))
      : state.y;

  const { asset } = state;

  return (
    <div
      role="menu"
      aria-label={`Context menu for ${asset.title}`}
      onClick={(e) => e.stopPropagation()}
      style={{ left: `${x}px`, top: `${y}px` }}
      className="animate-menu-in fixed z-50 w-[216px] overflow-hidden rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onCreateShareLink(asset);
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-text-primary transition-colors hover:bg-surface-hover"
      >
        <Share2 className="h-4 w-4 text-text-secondary" />
        Create Share Link
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          window.open(reviewHref, "_blank", "noopener,noreferrer");
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-text-primary transition-colors hover:bg-surface-hover"
      >
        <ExternalLink className="h-4 w-4 text-text-secondary" />
        Open in New Tab
      </button>

      <div className="my-1.5 h-px bg-border-subtle" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onDownload(asset);
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-text-primary transition-colors hover:bg-surface-hover"
      >
        <Download className="h-4 w-4 text-text-secondary" />
        Download
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          const fullUrl = `${window.location.origin}${reviewHref}`;
          void navigator.clipboard?.writeText(fullUrl);
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-text-primary transition-colors hover:bg-surface-hover"
      >
        <Link2 className="h-4 w-4 text-text-secondary" />
        Copy Clip URL
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onUploadNewVersion(asset);
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-text-primary transition-colors hover:bg-surface-hover"
      >
        <Upload className="h-4 w-4 text-text-secondary" />
        Upload New Version
      </button>

      <div className="my-1.5 h-px bg-border-subtle" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onDuplicate(asset);
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-text-primary transition-colors hover:bg-surface-hover"
      >
        <Copy className="h-4 w-4 text-text-secondary" />
        Duplicate
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onRename(asset);
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-text-primary transition-colors hover:bg-surface-hover"
      >
        <Pencil className="h-4 w-4 text-text-secondary" />
        Rename
      </button>

      <div className="my-1.5 h-px bg-border-subtle" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onDelete(asset.id);
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-danger-fg transition-colors hover:bg-danger-bg"
      >
        <Trash2 className="h-4 w-4" />
        Delete
      </button>
    </div>
  );
}
