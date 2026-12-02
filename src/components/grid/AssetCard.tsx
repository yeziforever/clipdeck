"use client";

import { useState } from "react";
import Link from "next/link";
import { Film, MessageSquare } from "lucide-react";
import type { MockAsset, ReviewStatus } from "@/lib/mock/data";
import { formatAspectRatio } from "@/lib/projection";
import { formatShortDuration } from "@/lib/timecode";
import { StatusPill } from "./StatusPill";

interface AssetCardProps {
  asset: MockAsset;
  selected: boolean;
  reviewHref?: string;
  onToggleSelect: (id: string) => void;
  onStatusChange: (id: string, next: ReviewStatus) => void;
}

const SPRITE_COLS = 10;
const SPRITE_ROWS = 2;
const TOTAL_SPRITE_FRAMES = SPRITE_COLS * SPRITE_ROWS;

export function AssetCard({
  asset,
  selected,
  reviewHref,
  onToggleSelect,
  onStatusChange,
}: AssetCardProps) {
  const [scrubFraction, setScrubFraction] = useState<number | null>(null);
  const [spriteLoaded, setSpriteLoaded] = useState(false);

  const activeVersion =
    asset.versions.find((v) => v.id === asset.activeVersionId) ??
    asset.versions[0];

  if (!activeVersion) return null;

  const aspectTag = formatAspectRatio(activeVersion.width, activeVersion.height);
  const frameIndex =
    scrubFraction === null
      ? 0
      : Math.min(
          TOTAL_SPRITE_FRAMES - 1,
          Math.max(0, Math.floor(scrubFraction * TOTAL_SPRITE_FRAMES))
        );
  const col = frameIndex % SPRITE_COLS;
  const row = Math.floor(frameIndex / SPRITE_COLS);
  const bgPosX = `${(col / (SPRITE_COLS - 1)) * 100}%`;
  const bgPosY = `${(row / (SPRITE_ROWS - 1)) * 100}%`;

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-xl border bg-surface shadow-md shadow-black/40 transition-all ${
        selected
          ? "border-accent ring-1 ring-accent"
          : "border-border-subtle hover:border-border-strong hover:bg-surface-hover"
      }`}
    >
      {/* 4:3 Balanced Cinema Frame (~60% media / ~40% metadata & controls) */}
      <div
        className="relative aspect-[4/3] w-full overflow-hidden border-b border-border-subtle bg-media"
        onMouseEnter={() => {
          if (!spriteLoaded) setSpriteLoaded(true);
        }}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width <= 0) return;
          const frac = Math.max(
            0,
            Math.min(1, (e.clientX - rect.left) / rect.width)
          );
          setScrubFraction(frac);
        }}
        onMouseLeave={() => setScrubFraction(null)}
      >
        <Link
          href={reviewHref ?? `/review/${asset.id}`}
          aria-label={`Open ${asset.title} in review player`}
          className="flex h-full w-full items-center justify-center"
        >
          {scrubFraction !== null && spriteLoaded && activeVersion.spriteUrl ? (
            <div
              role="img"
              aria-label={`Preview frame ${frameIndex + 1}`}
              className="max-h-full max-w-full"
              style={{
                aspectRatio: `${activeVersion.width || 16} / ${activeVersion.height || 9}`,
                height: activeVersion.height >= activeVersion.width ? "100%" : "auto",
                width: activeVersion.width > activeVersion.height ? "100%" : "auto",
                backgroundImage: `url(${activeVersion.spriteUrl})`,
                backgroundSize: `${SPRITE_COLS * 100}% ${SPRITE_ROWS * 100}%`,
                backgroundPosition: `${bgPosX} ${bgPosY}`,
                backgroundRepeat: "no-repeat",
              }}
            />
          ) : activeVersion.posterUrl ? (
            <img
              src={activeVersion.posterUrl}
              alt={asset.title}
              loading="lazy"
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-text-muted">
              <Film className="h-7 w-7 opacity-60" />
              <span className="font-mono text-[10px]">MP4 Ready</span>
            </div>
          )}
        </Link>

        {/* Top-left selection checkbox */}
        <label
          className={`absolute left-2 top-2 z-10 flex h-5 w-5 cursor-pointer items-center justify-center rounded border transition-opacity ${
            selected
              ? "border-accent bg-accent opacity-100"
              : "border-border-strong bg-canvas/75 opacity-0 group-hover:opacity-100"
          }`}
        >
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(asset.id)}
            aria-label={`Select ${asset.title}`}
            className="sr-only"
          />
          {selected ? (
            <span className="text-[11px] font-bold text-accent-ink">✓</span>
          ) : null}
        </label>

        {/* Top-right technical tag (aspect + version) */}
        <span className="pointer-events-none absolute right-2 top-2 rounded bg-canvas/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-text-secondary backdrop-blur-xs">
          {aspectTag}
          {activeVersion.versionNumber > 1
            ? ` · v${activeVersion.versionNumber}`
            : ""}
        </span>

        {/* Bottom-left combined duration + comments pill */}
        <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-1.5">
          <span className="rounded bg-canvas/85 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-text-primary backdrop-blur-xs">
            {formatShortDuration(activeVersion.durationMs)}
          </span>
          {asset.commentCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded bg-canvas/85 px-1.5 py-0.5 font-mono text-[10px] text-accent backdrop-blur-xs">
              <MessageSquare className="h-2.5 w-2.5" />
              {asset.commentCount}
            </span>
          ) : null}
        </div>

        {/* Amber hover-scrub indicator */}
        {scrubFraction !== null ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-border-subtle">
            <div
              className="h-full bg-accent"
              style={{ width: `${scrubFraction * 100}%` }}
            />
          </div>
        ) : null}
      </div>

      {/* Balanced Card Footer: Full-Width Title + Metadata + Dedicated Status Row */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 px-3.5 py-3">
        <div className="space-y-1">
          <Link
            href={reviewHref ?? `/review/${asset.id}`}
            title={asset.title}
            className="block truncate text-[13px] font-semibold leading-snug text-text-primary transition-colors hover:text-accent"
          >
            {asset.title}
          </Link>
          <p className="truncate text-[12px] text-text-secondary">
            {asset.uploadedBy} · {asset.createdAtLabel}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-2.5">
          <StatusPill
            status={asset.reviewStatus}
            onChange={(next) => onStatusChange(asset.id, next)}
          />
          <span className="font-mono text-[11px] text-text-muted">
            {aspectTag}
          </span>
        </div>
      </div>
    </article>
  );
}
