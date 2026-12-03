"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, Lock, Paperclip, Play } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { ClipDeckLogo } from "@/components/shell/ClipDeckLogo";

interface LandingHomeProps {
  studioHref?: string | null;
}

const TIMELINE_BEATS = [
  {
    id: "b1",
    frame: "00:00:03:18",
    pct: 14,
    shot: "SC01 · WIDE ESTABLISHING",
    ratio: "9:16",
    author: "Aarav",
    initials: "AM",
    note: "Cut 6 frames earlier on the door slam.",
    attachment: "cut-ref.png",
    status: "revisions" as const,
  },
  {
    id: "b2",
    frame: "00:00:11:04",
    pct: 46,
    shot: "SC04 · CLOSE-UP GRADE",
    ratio: "9:16",
    author: "Kira",
    initials: "KR",
    note: "Warm up skin tones +3 and pull back highlights on the window.",
    attachment: null,
    status: "needs_review" as const,
  },
  {
    id: "b3",
    frame: "00:00:22:19",
    pct: 79,
    shot: "SC09 · TITLE LOCKUP",
    ratio: "16:9",
    author: "Devon",
    initials: "DL",
    note: "Kerning and safe-zone margin look locked. Good to export.",
    attachment: null,
    status: "approved" as const,
  },
];

const KEYCAPS = [
  { key: "J", label: "Reverse" },
  { key: "K", label: "Pause" },
  { key: "L", label: "Forward" },
  { key: ",", label: "-1 Frame" },
  { key: ".", label: "+1 Frame" },
  { key: "C", label: "Pin Note" },
] as const;

const FILMSTRIP_FRAMES = [
  { tc: "00:02", tag: "INT. KITCHEN", tone: "from-surface via-surface-hover to-media" },
  { tc: "00:06", tag: "CU · HANDS", tone: "from-media via-surface to-surface-hover" },
  { tc: "00:10", tag: "OTS · DIALOGUE", tone: "from-surface-hover via-media to-surface" },
  { tc: "00:14", tag: "GRADE PASS", tone: "from-surface via-media to-surface-hover" },
  { tc: "00:18", tag: "TRACKING", tone: "from-media via-surface-hover to-surface" },
  { tc: "00:22", tag: "END CARD", tone: "from-surface via-surface-hover to-canvas" },
] as const;

export function LandingHome({ studioHref = null }: LandingHomeProps) {
  const router = useRouter();
  const [scrubPct, setScrubPct] = useState(46);
  const [activeBeatId, setActiveBeatId] = useState<string>("b2");
  const [activeKey, setActiveKey] = useState<string>("K");
  const [hoveredStripIdx, setHoveredStripIdx] = useState<number>(3);

  const activeBeat =
    TIMELINE_BEATS.find((b) => b.id === activeBeatId) ?? TIMELINE_BEATS[1]!;

  // Convert scrubPct (0..100) into a live 24fps SMPTE timecode (00:00:00:00 .. 00:00:29:23)
  const totalFrames = Math.round((scrubPct / 100) * (30 * 24 - 1));
  const secs = Math.floor(totalFrames / 24);
  const frames = totalFrames % 24;
  const liveTimecode = `00:00:${String(secs).padStart(2, "0")}:${String(
    frames
  ).padStart(2, "0")}`;

  const primaryHref = studioHref ?? "/login?mode=signup";

  return (
    <div className="min-h-screen bg-canvas text-text-primary selection:bg-accent-soft selection:text-text-primary">
      {/* Broadcast Top Bar — Hairline, asymmetric, utilitarian */}
      <header className="sticky top-0 z-40 border-b border-border-subtle bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1360px] items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="flex cursor-pointer items-center gap-2.5 text-text-primary"
            >
              <ClipDeckLogo />
              <span className="text-sm font-bold tracking-tight">
                {BRAND.name}
              </span>
            </button>
            <span className="hidden h-3.5 w-px bg-border-strong sm:block" />
            <span className="hidden text-[11px] font-medium tabular-nums tracking-wide text-text-muted sm:block">
              VIDEO REVIEW STUDIO · 24/30/60 FPS
            </span>
          </div>

          <div className="flex items-center gap-2">
            {studioHref ? (
              <button
                type="button"
                onClick={() => router.push(studioHref)}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-cta px-3.5 text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
              >
                Open Studio
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => router.push("/login")}
                  className="h-8 cursor-pointer rounded-md px-3 text-xs font-medium text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/login?mode=signup")}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-cta px-3.5 text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
                >
                  Create Workspace
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1360px] px-5 sm:px-8">
        {/* Asymmetric Editorial Hero + Live Scrubbable Monitor */}
        <section className="grid grid-cols-1 gap-10 border-b border-border-subtle py-14 lg:grid-cols-12 lg:items-end lg:py-20">
          {/* Left: Stark, Left-Aligned Editorial Typography */}
          <div className="lg:col-span-6">
            <div className="mb-5 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
              <span>Post-Production Review Deck</span>
            </div>

            <h1 className="text-[42px] font-bold leading-[1.02] tracking-[-0.035em] text-text-primary sm:text-[62px]">
              Notes pinned to the exact frame.
            </h1>

            <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-text-secondary">
              ClipDeck is a fast, private review room for editors and their
              clients. Upload raw cuts straight to your own 1 TB Drive, scrub
              instantly over 720p faststart proxies, sketch on frames, and get
              clean sign-off without per-seat subscriptions.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => router.push(primaryHref)}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-md bg-cta px-5 text-sm font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
              >
                {studioHref ? "Enter Workspace" : "Open Your Deck"}
                <ArrowUpRight className="h-4 w-4" />
              </button>
              {!studioHref ? (
                <button
                  type="button"
                  onClick={() => router.push("/login")}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-md border border-border-strong bg-transparent px-5 text-sm font-medium text-text-primary transition-colors hover:bg-surface"
                >
                  Sign In
                </button>
              ) : null}
            </div>
          </div>

          {/* Right: Live Scrubbable Broadcast Monitor */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-xl border border-border-strong bg-sidebar">
              {/* Monitor Header Bar */}
              <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5 text-[11px]">
                <div className="flex items-center gap-2 text-text-secondary">
                  <span className="font-semibold text-text-primary">
                    {activeBeat.shot}
                  </span>
                  <span className="rounded bg-surface px-1.5 py-0.5 tabular-nums text-[10px] text-text-muted">
                    {activeBeat.ratio}
                  </span>
                </div>
                <span className="font-semibold tabular-nums text-accent">
                  {liveTimecode}
                </span>
              </div>

              {/* Interactive Monitor Canvas — Hovering scrubs live SMPTE timecode */}
              <div
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width <= 0) return;
                  const pct = Math.max(
                    0,
                    Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)
                  );
                  setScrubPct(pct);
                }}
                className="relative flex aspect-[16/10] w-full cursor-ew-resize items-center justify-center overflow-hidden bg-media"
              >
                {/* Safe-zone broadcast hairlines */}
                <div className="pointer-events-none absolute inset-6 border border-border-subtle/50" />
                <div className="pointer-events-none absolute inset-11 border border-dashed border-border-subtle/35" />

                {/* 9:16 Vertical Cut Frame */}
                <div className="relative flex h-[78%] aspect-[9/16] flex-col items-center justify-center overflow-hidden rounded-md border border-border-strong bg-canvas">
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 opacity-25"
                    style={{
                      background:
                        "linear-gradient(155deg, var(--cta) 0%, transparent 55%, var(--accent) 100%)",
                    }}
                  />
                  {/* Live hand-drawn annotation stroke */}
                  <svg
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    viewBox="0 0 120 210"
                  >
                    <path
                      d="M 28 74 C 46 52, 88 58, 92 84 C 95 106, 52 116, 30 96 Z"
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="2.2"
                    />
                    <path
                      d="M 88 118 L 68 98"
                      stroke="var(--accent)"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="relative flex h-10 w-10 items-center justify-center rounded-full border border-border-strong bg-canvas/85 text-text-primary">
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  </div>
                </div>

                {/* Live Playhead Vertical Hairline */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-px bg-accent/70"
                  style={{ left: `${scrubPct}%` }}
                />

                {/* Bottom-left active note overlay */}
                <div className="pointer-events-none absolute bottom-3 left-3 max-w-[78%] rounded-lg border border-border-strong bg-canvas/90 px-3 py-2 backdrop-blur-sm">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="font-semibold text-text-primary">
                      {activeBeat.author}
                    </span>
                    <span className="tabular-nums text-accent">
                      {activeBeat.frame}
                    </span>
                    {activeBeat.attachment ? (
                      <span className="inline-flex items-center gap-1 text-text-muted">
                        <Paperclip className="h-3 w-3" />
                        {activeBeat.attachment}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-text-secondary">
                    {activeBeat.note}
                  </p>
                </div>
              </div>

              {/* Scrubber Ruler + Clickable Timeline Pins */}
              <div className="border-t border-border-subtle bg-sidebar px-4 py-3">
                <div className="relative h-1.5 w-full rounded-full bg-surface">
                  <div
                    className="brand-progress-bar h-full rounded-full"
                    style={{ width: `${scrubPct}%` }}
                  />
                </div>
                <div className="relative mt-2.5 flex items-center justify-between">
                  <div className="relative h-6 flex-1">
                    {TIMELINE_BEATS.map((beat) => {
                      const selected = beat.id === activeBeat.id;
                      return (
                        <button
                          key={beat.id}
                          type="button"
                          onClick={() => {
                            setActiveBeatId(beat.id);
                            setScrubPct(beat.pct);
                          }}
                          style={{ left: `${beat.pct}%` }}
                          className={`absolute top-0 flex h-6 w-6 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full text-[10px] font-bold transition-transform ${
                            selected
                              ? "scale-110 bg-accent text-accent-ink ring-2 ring-accent/35"
                              : "bg-surface-hover text-text-primary hover:scale-105"
                          }`}
                          title={`${beat.author} at ${beat.frame}`}
                        >
                          {beat.initials}
                        </button>
                      );
                    })}
                  </div>
                  <span className="ml-3 text-[10px] uppercase tracking-wider text-text-muted">
                    Move cursor to scrub
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Architectural Bento Grid — 4 Distinct Interactive Surfaces (No Icon-Box Slop) */}
        <section className="grid grid-cols-1 border-b border-border-subtle lg:grid-cols-12">
          {/* Cell 1: 60-Frame Hover-Scrub Filmstrip */}
          <div className="border-b border-border-subtle py-10 lg:col-span-7 lg:border-b-0 lg:border-r lg:pr-10">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
                  01 / Instant Scrubbing
                </p>
                <h2 className="mt-2 text-xl font-semibold tracking-tight text-text-primary">
                  Hover any clip to scrub 60 frames with zero buffering.
                </h2>
              </div>
              <span className="shrink-0 text-xs tabular-nums text-accent">
                {FILMSTRIP_FRAMES[hoveredStripIdx]?.tc}
              </span>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {FILMSTRIP_FRAMES.map((frame, i) => {
                const active = i === hoveredStripIdx;
                return (
                  <button
                    key={frame.tc}
                    type="button"
                    onMouseEnter={() => setHoveredStripIdx(i)}
                    onClick={() => setHoveredStripIdx(i)}
                    className={`group relative aspect-[3/4] cursor-pointer overflow-hidden rounded-lg border bg-gradient-to-b text-left transition-all ${
                      frame.tone
                    } ${
                      active
                        ? "border-accent ring-1 ring-accent/40"
                        : "border-border-subtle opacity-75 hover:opacity-100"
                    }`}
                  >
                    <span className="absolute left-1.5 top-1.5 text-[9px] font-semibold tracking-wider text-text-muted">
                      {frame.tag}
                    </span>
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-canvas/85 px-1 py-0.5 text-[10px] font-semibold tabular-nums text-text-primary">
                      {frame.tc}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="mt-4 text-xs leading-relaxed text-text-secondary">
              Every upload automatically generates a lightweight 720p faststart
              proxy and a 10×6 WebP sprite sheet in the background, cached on
              local SSD for sub-50ms playback while your original stays intact.
            </p>
          </div>

          {/* Cell 2: Physical NLE Keyboard Shuttle */}
          <div className="py-10 lg:col-span-5 lg:pl-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
              02 / Editor Transport
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-text-primary">
              Muscle-memory shortcuts from Premiere &amp; Resolve.
            </h2>

            <div className="mt-6 grid grid-cols-3 gap-2.5">
              {KEYCAPS.map((item) => {
                const pressed = activeKey === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveKey(item.key)}
                    className={`flex cursor-pointer flex-col items-start justify-between rounded-lg border p-3 text-left transition-all ${
                      pressed
                        ? "border-accent bg-surface-hover shadow-inner"
                        : "border-border-strong bg-sidebar hover:bg-surface"
                    }`}
                  >
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded border text-xs font-bold ${
                        pressed
                          ? "border-accent bg-accent text-accent-ink"
                          : "border-border-strong bg-canvas text-text-primary"
                      }`}
                    >
                      {item.key}
                    </span>
                    <span className="mt-3 text-[11px] font-medium text-text-secondary">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Second Architectural Row: Client Sharing + Raw Telemetry Spec Sheet */}
        <section className="grid grid-cols-1 border-b border-border-subtle lg:grid-cols-12">
          {/* Cell 3: Client Share Room */}
          <div className="border-b border-border-subtle py-10 lg:col-span-5 lg:border-b-0 lg:border-r lg:pr-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
              03 / Client Delivery
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-text-primary">
              One link. Zero client accounts.
            </h2>
            <p className="mt-3 text-xs leading-relaxed text-text-secondary">
              Send password-protected review links with optional expiry dates
              and download controls. Clients leave timecoded notes and attach
              5 MB photo or PDF references directly in the browser.
            </p>

            <div className="mt-6 rounded-lg border border-border-subtle bg-sidebar p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-text-primary">
                  <Lock className="h-3.5 w-3.5 text-accent" />
                  Client Cut v2 · Protected
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-status-approved-fg">
                  <Check className="h-3 w-3" />
                  Active
                </span>
              </div>
              <div className="mt-2.5 flex items-center justify-between rounded bg-canvas px-2.5 py-1.5 text-[11px] text-text-muted">
                <span className="truncate">clipdeck.app/s/ep04-final-v2</span>
                <span className="shrink-0 font-semibold text-text-secondary">
                  Downloads Off
                </span>
              </div>
            </div>
          </div>

          {/* Cell 4: Raw Spec Sheet (Linear / Teenage Engineering style) */}
          <div className="py-10 lg:col-span-7 lg:pl-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
              04 / Architecture &amp; Storage
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-text-primary">
              Your own storage. Zero cloud markup.
            </h2>

            <dl className="mt-6 divide-y divide-border-subtle border-y border-border-subtle text-xs">
              <div className="grid grid-cols-3 py-3">
                <dt className="text-text-muted">Storage Backends</dt>
                <dd className="col-span-2 font-medium text-text-primary">
                  1 TB Google Drive · Cloudflare R2 · S3 · Local Disk
                </dd>
              </div>
              <div className="grid grid-cols-3 py-3">
                <dt className="text-text-muted">Playback Pipeline</dt>
                <dd className="col-span-2 font-medium text-text-primary">
                  Auto 720p H.264 faststart proxy + 1-second GOP + SSD LRU cache
                </dd>
              </div>
              <div className="grid grid-cols-3 py-3">
                <dt className="text-text-muted">Attachments</dt>
                <dd className="col-span-2 font-medium text-text-primary">
                  Images up to 5 MB (inline lightbox) &amp; PDF scripts
                </dd>
              </div>
              <div className="grid grid-cols-3 py-3">
                <dt className="text-text-muted">Permanent Delete</dt>
                <dd className="col-span-2 font-medium text-text-primary">
                  Purges original, proxy, poster, sprite &amp; attachments from
                  Drive
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Minimal Editorial Closing Strip */}
        <section className="flex flex-col items-start justify-between gap-6 py-16 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
              Built for the cut, not the committee.
            </h2>
            <p className="mt-1.5 text-sm text-text-secondary">
              Spin up your private workspace and upload your first sequence.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push(primaryHref)}
            className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-md bg-cta px-6 text-sm font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
          >
            {studioHref ? "Open Studio" : "Create Workspace"}
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </section>
      </main>

      {/* Utilitarian Studio Footer */}
      <footer className="border-t border-border-subtle">
        <div className="mx-auto flex max-w-[1360px] flex-col items-center justify-between gap-3 px-5 py-6 text-xs text-text-muted sm:flex-row sm:px-8">
          <div className="flex items-center gap-2">
            <ClipDeckLogo />
            <span className="font-semibold text-text-primary">
              {BRAND.name}
            </span>
          </div>
          <span className="tabular-nums">
            Frame-accurate review · 9:16 &amp; 16:9 native
          </span>
        </div>
      </footer>
    </div>
  );
}
