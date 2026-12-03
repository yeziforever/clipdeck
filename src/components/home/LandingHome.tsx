"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  Film,
  Layers,
  Lock,
  MessageSquarePlus,
  Paperclip,
  PenTool,
  Play,
  Share2,
  Sparkles,
  Upload,
  Zap,
} from "lucide-react";
import { BRAND } from "@/lib/brand";
import { ClipDeckLogo } from "@/components/shell/ClipDeckLogo";

interface LandingHomeProps {
  studioHref?: string | null;
}

const PREVIEW_PINS = [
  {
    id: "pin-1",
    pct: 22,
    tc: "00:00:04:12",
    initials: "AM",
    author: "Aarav M.",
    time: "2m ago",
    body: "Tighten the cut by 6 frames right before the beat drop.",
    attachment: "pacing-ref.png",
    resolved: false,
  },
  {
    id: "pin-2",
    pct: 54,
    tc: "00:00:14:08",
    initials: "KR",
    author: "Kira R.",
    time: "14m ago",
    body: "Lift shadows on the subject's jacket + warm highlights slightly.",
    attachment: null,
    resolved: false,
  },
  {
    id: "pin-3",
    pct: 81,
    tc: "00:00:26:02",
    initials: "DL",
    author: "Devon L.",
    time: "1h ago",
    body: "End card typography looks super sharp — approved!",
    attachment: null,
    resolved: true,
  },
] as const;

const FEATURES = [
  {
    icon: PenTool,
    title: "Frame-Accurate Annotations",
    desc: "Step frame-by-frame with J/K/L transport and draw freehand, arrows, or boxes directly onto any video frame.",
  },
  {
    icon: Zap,
    title: "720p Faststart Proxies & Sprites",
    desc: "Automatic faststart proxies and 60-frame WebP hover-scrubbing for instant playback while keeping full originals.",
  },
  {
    icon: Paperclip,
    title: "Timecoded Comments & References",
    desc: "Pin feedback to exact timecodes and attach up to 5 MB visual references or PDF scripts with inline preview.",
  },
  {
    icon: Lock,
    title: "Password-Protected Share Links",
    desc: "Send clients a distraction-free review room with optional passwords, expiry dates, and download controls.",
  },
  {
    icon: Layers,
    title: "Version Stacking & Status Flow",
    desc: "Track Needs Review, In Progress, Revisions, and Approved across v1/v2 cuts without losing comment history.",
  },
  {
    icon: Cloud,
    title: "Your Storage, Full Ownership",
    desc: "Backed directly by your own 1 TB Google Drive or S3/R2 bucket with instant cloud cleanup on permanent delete.",
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: "01",
    icon: Upload,
    title: "Upload Any Cut",
    desc: "Drop 9:16 Reels or 16:9 Masters. ClipDeck streams multipart chunks straight to your storage and builds faststart proxies in the background.",
  },
  {
    step: "02",
    icon: MessageSquarePlus,
    title: "Annotate Frame-by-Frame",
    desc: "Click anywhere on the timeline to pin timecoded notes, sketch visual callouts, or attach reference images and PDFs.",
  },
  {
    step: "03",
    icon: Share2,
    title: "Share & Get Approval",
    desc: "Generate a clean review link in one click. Clients watch, leave notes with zero sign-up friction, and sign off fast.",
  },
] as const;

export function LandingHome({ studioHref = null }: LandingHomeProps) {
  const router = useRouter();
  const [activePinId, setActivePinId] = useState<string>(PREVIEW_PINS[1].id);
  const activePin =
    PREVIEW_PINS.find((p) => p.id === activePinId) ?? PREVIEW_PINS[1];

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-canvas text-text-primary selection:bg-accent-soft selection:text-text-primary">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-border-subtle bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex cursor-pointer items-center gap-2.5 text-text-primary transition-opacity hover:opacity-90"
          >
            <ClipDeckLogo />
            <span className="text-[15px] font-bold tracking-tight">
              {BRAND.name}
            </span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-xs font-medium text-text-secondary md:flex"
          >
            <button
              type="button"
              onClick={() => scrollToSection("features")}
              className="cursor-pointer transition-colors hover:text-text-primary"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("workflow")}
              className="cursor-pointer transition-colors hover:text-text-primary"
            >
              Workflow
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("preview")}
              className="cursor-pointer transition-colors hover:text-text-primary"
            >
              Studio Preview
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            {studioHref ? (
              <button
                type="button"
                onClick={() => router.push(studioHref)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-cta px-4 text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
              >
                Open Studio
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => router.push("/login")}
                  className="h-9 cursor-pointer rounded-lg px-3.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/login?mode=signup")}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-cta px-4 text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
                >
                  Get Started
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden px-6 pb-20 pt-20 sm:pt-24">
        {/* Subtle Argon Ambient Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 h-[420px] w-[760px] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
          style={{
            background:
              "radial-gradient(circle at 50% 30%, var(--accent), var(--cta) 45%, transparent 72%)",
          }}
        />

        <div className="relative mx-auto max-w-4xl text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border-strong bg-surface/80 px-3.5 py-1 text-[11px] font-medium text-text-secondary backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span>Frame-Accurate Cloud Video Review Studio</span>
          </div>

          <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-text-primary sm:text-6xl sm:leading-[1.08]">
            Review video at frame speed.{" "}
            <span className="text-accent">Built for editors &amp; clients.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-text-secondary sm:text-base">
            Upload 9:16 Reels or 16:9 Masters, draw directly on any frame,
            collect timecoded feedback with photo &amp; PDF attachments, and
            share password-protected review rooms — powered by your own cloud
            storage.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                router.push(studioHref ?? "/login?mode=signup")
              }
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-cta px-6 text-sm font-semibold text-cta-ink shadow-lg shadow-black/40 transition-colors hover:bg-cta-hover"
            >
              {studioHref ? "Open Your Studio" : "Start Reviewing Free"}
              <ArrowRight className="h-4 w-4" />
            </button>
            {!studioHref ? (
              <button
                type="button"
                onClick={() => router.push("/login")}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-border-strong bg-surface px-6 text-sm font-medium text-text-primary transition-colors hover:bg-surface-hover"
              >
                Sign In to Workspace
              </button>
            ) : null}
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-text-muted">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
              720p faststart proxies
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
              60-frame WebP scrubbing
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
              Zero client sign-up required
            </span>
          </div>
        </div>

        {/* Interactive ClipDeck Studio Preview Mockup */}
        <div id="preview" className="relative mx-auto mt-14 max-w-5xl">
          <div className="overflow-hidden rounded-2xl border border-border-strong bg-sidebar shadow-2xl shadow-black/70">
            {/* Mock Player Top Bar */}
            <div className="flex h-11 items-center justify-between border-b border-border-subtle bg-sidebar px-4">
              <div className="flex items-center gap-2.5">
                <Film className="h-4 w-4 text-accent" />
                <span className="text-xs font-semibold text-text-primary">
                  EP04_Final_Grade.mp4
                </span>
                <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-text-secondary">
                  v2
                </span>
                <span className="hidden rounded-full bg-status-review-bg px-2 py-0.5 text-[10px] font-semibold text-status-review-fg sm:inline">
                  Needs Review
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-surface px-2 py-0.5 text-[11px] font-medium tabular-nums text-text-secondary">
                  {activePin.tc} · 24 fps
                </span>
                <span className="rounded-md bg-cta px-2.5 py-1 text-[11px] font-semibold text-cta-ink">
                  Share
                </span>
              </div>
            </div>

            {/* Mock Player Stage + Comment Sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Video Canvas + Scrubber */}
              <div className="flex flex-col justify-between bg-media p-5 lg:col-span-8">
                <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-canvas">
                  {/* Subtle studio stage gradient */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 opacity-35"
                    style={{
                      background:
                        "radial-gradient(circle at 60% 38%, var(--cta), transparent 62%)",
                    }}
                  />
                  {/* Rule of thirds guide */}
                  <svg
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
                    viewBox="0 0 300 168"
                    preserveAspectRatio="none"
                  >
                    <line x1="100" y1="0" x2="100" y2="168" stroke="currentColor" strokeWidth="0.6" />
                    <line x1="200" y1="0" x2="200" y2="168" stroke="currentColor" strokeWidth="0.6" />
                    <line x1="0" y1="56" x2="300" y2="56" stroke="currentColor" strokeWidth="0.6" />
                    <line x1="0" y1="112" x2="300" y2="112" stroke="currentColor" strokeWidth="0.6" />
                  </svg>

                  {/* Stylized 9:16 vertical clip frame with live annotation callout */}
                  <div className="relative flex h-[84%] aspect-[9/16] items-center justify-center rounded-lg border border-border-strong bg-surface/90 shadow-xl">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-canvas/85 text-text-primary ring-1 ring-border-strong">
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    </div>
                    <svg
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      viewBox="0 0 120 210"
                    >
                      <ellipse
                        cx="62"
                        cy="84"
                        rx="34"
                        ry="24"
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth="2.2"
                        strokeDasharray="4 3"
                      />
                    </svg>
                    <span className="absolute bottom-2 right-2 rounded bg-canvas/85 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-text-secondary">
                      9:16 · 720p Proxy
                    </span>
                  </div>
                </div>

                {/* Interactive Timeline with Comment Pins */}
                <div className="mt-4">
                  <div className="relative h-1.5 w-full rounded-full bg-surface">
                    <div
                      className="brand-progress-bar h-full rounded-full transition-all duration-200"
                      style={{ width: `${activePin.pct}%` }}
                    />
                  </div>
                  <div className="relative mt-2.5 h-7">
                    {PREVIEW_PINS.map((pin) => {
                      const isSelected = pin.id === activePin.id;
                      return (
                        <button
                          key={pin.id}
                          type="button"
                          onClick={() => setActivePinId(pin.id)}
                          style={{ left: `${pin.pct}%` }}
                          className={`absolute top-0 flex h-6 w-6 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full text-[10px] font-bold transition-transform ${
                            isSelected
                              ? "scale-110 bg-accent text-accent-ink ring-2 ring-accent/40"
                              : "bg-cta text-cta-ink opacity-85 hover:scale-105 hover:opacity-100"
                          }`}
                          title={`${pin.author} @ ${pin.tc}`}
                        >
                          {pin.initials}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Mock Comments Sidebar */}
              <div className="flex flex-col border-t border-border-subtle bg-sidebar p-4 lg:col-span-4 lg:border-l lg:border-t-0">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold text-text-primary">
                    Comments ({PREVIEW_PINS.length})
                  </span>
                  <span className="text-[11px] text-text-muted">
                    Click any pin
                  </span>
                </div>

                <div className="space-y-2.5">
                  {PREVIEW_PINS.map((pin) => {
                    const isSelected = pin.id === activePin.id;
                    return (
                      <button
                        key={pin.id}
                        type="button"
                        onClick={() => setActivePinId(pin.id)}
                        className={`block w-full cursor-pointer rounded-xl border p-3 text-left transition-all ${
                          isSelected
                            ? "border-border-strong bg-surface-hover"
                            : "border-transparent bg-surface/65 hover:border-border-subtle hover:bg-surface"
                        } ${pin.resolved ? "opacity-65" : ""}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cta text-[10px] font-bold text-cta-ink">
                              {pin.initials}
                            </span>
                            <span className="text-xs font-semibold text-text-primary">
                              {pin.author}
                            </span>
                            <span className="text-[11px] text-text-muted">
                              {pin.time}
                            </span>
                          </div>
                          {pin.resolved ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-status-approved-fg" />
                          ) : null}
                        </div>

                        <p className="mt-2 pl-8 text-xs leading-relaxed text-text-primary">
                          <span className="mr-1.5 inline-block rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-accent">
                            {pin.tc}
                          </span>
                          {pin.body}
                        </p>

                        {pin.attachment ? (
                          <div className="mt-2 pl-8">
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-canvas px-2 py-1 text-[11px] text-text-secondary">
                              <Paperclip className="h-3 w-3 text-accent" />
                              {pin.attachment}
                            </span>
                          </div>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section
        id="features"
        className="border-t border-border-subtle bg-sidebar/50 px-6 py-20"
      >
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Studio Capabilities
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
              Everything you need for fast video sign-off.
            </h2>
            <p className="mt-2 text-sm text-text-secondary">
              Designed for solo editors and lean post-production teams who want
              Frame.io speed without per-seat bloat.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-xl border border-border-subtle bg-surface p-5 transition-colors hover:border-border-strong hover:bg-surface-hover"
                >
                  <div className="mb-3.5 flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    {f.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-text-secondary">
                    {f.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3-Step Workflow */}
      <section id="workflow" className="border-t border-border-subtle px-6 py-20">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              How It Works
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
              From rough cut to final approval in three steps.
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-xl border border-border-subtle bg-sidebar p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold tabular-nums text-accent">
                      {item.step}
                    </span>
                    <Icon className="h-4 w-4 text-text-muted" />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-text-primary">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-text-secondary">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final CTA Banner */}
      <section className="px-6 pb-20">
        <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-border-strong bg-surface p-8 text-center sm:p-12">
          <h2 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Ready to ship your next cut faster?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-text-secondary">
            Create your ClipDeck workspace in seconds and start reviewing
            frame-accurately with your clients.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => router.push(studioHref ?? "/login?mode=signup")}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-cta px-6 text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
            >
              {studioHref ? "Open Studio" : "Create Studio Account"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            {!studioHref ? (
              <button
                type="button"
                onClick={() => router.push("/login")}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border-strong bg-sidebar px-5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover"
              >
                Sign In
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border-subtle px-6 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2 text-xs text-text-secondary">
            <ClipDeckLogo />
            <span className="font-semibold text-text-primary">{BRAND.name}</span>
            <span>· Cloud Video Review Studio</span>
          </div>
          <p className="text-xs text-text-muted">
            Built for frame-accurate creative feedback.
          </p>
        </div>
      </footer>
    </div>
  );
}
