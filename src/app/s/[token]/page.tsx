"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Clapperboard,
  Download,
  Film,
  Loader2,
  MessageSquare,
} from "lucide-react";
import { BRAND } from "@/lib/brand";
import {
  MOCK_ASSETS,
  MOCK_COMMENTS,
  MOCK_PROJECT,
  type MockAsset,
  type MockComment,
  type ReviewStatus,
} from "@/lib/mock/data";
import { formatAspectRatio } from "@/lib/projection";
import { formatShortDuration } from "@/lib/timecode";
import { StatusPill } from "@/components/grid/StatusPill";
import { ReviewPlayer } from "@/components/player/ReviewPlayer";
import { PasswordGate } from "@/components/share/PasswordGate";

const DEMO_TOKEN = "demo-mythos-review";
const DEMO_PASSWORD = "mythos2026";

export default function GuestSharePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const isDemo = token === DEMO_TOKEN;

  const [guestName, setGuestName] = useState<string | null>(null);
  const [loading, setLoading] = useState(!isDemo);
  const [error, setError] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("Shared Review");
  const [requiresPassword, setRequiresPassword] = useState(true);
  const [allowComments, setAllowComments] = useState(false);
  const [allowDownloads, setAllowDownloads] = useState(false);

  const [sharedAssets, setSharedAssets] = useState<MockAsset[]>(
    isDemo ? MOCK_ASSETS : []
  );
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [liveCommentsByVersion, setLiveCommentsByVersion] = useState<
    Record<string, MockComment[]>
  >({});

  const [pwInput, setPwInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const loadShareView = useCallback(async () => {
    if (isDemo) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(token)}`);
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? `Share link unavailable (${res.status})`);
      }
      const data = (await res.json()) as {
        projectName: string;
        requiresPassword: boolean;
        allowComments?: boolean;
        allowDownloads: boolean;
        assets: Array<{
          id: string;
          projectId: string;
          folderId: string | null;
          title: string;
          reviewStatus: ReviewStatus;
          activeVersionId: string | null;
          createdAt: string;
        }>;
      };

      setProjectName(data.projectName);
      setRequiresPassword(data.requiresPassword);
      setAllowComments(Boolean(data.allowComments));
      setAllowDownloads(data.allowDownloads);

      if (!data.requiresPassword) {
        const hydrated = await Promise.all(
          data.assets
            .filter((a) => Boolean(a.activeVersionId))
            .map(async (item) => {
              const verId = item.activeVersionId!;
              const [videoSignRes, posterSignRes, spriteSignRes, cRes] =
                await Promise.all([
                  fetch("/api/media/sign", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ assetVersionId: verId, kind: "video" }),
                  }),
                  fetch("/api/media/sign", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ assetVersionId: verId, kind: "poster" }),
                  }),
                  fetch("/api/media/sign", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ assetVersionId: verId, kind: "sprite" }),
                  }),
                  fetch(`/api/versions/${verId}/comments`),
                ]);

              const signedVideo = videoSignRes.ok
                ? ((await videoSignRes.json()) as { url: string })
                : { url: "" };
              const signedPoster = posterSignRes.ok
                ? ((await posterSignRes.json()) as { url: string })
                : { url: "" };
              const signedSprite = spriteSignRes.ok
                ? ((await spriteSignRes.json()) as { url: string })
                : { url: "" };

              const cData = cRes.ok
                ? ((await cRes.json()) as {
                    comments: Array<{
                      id: string;
                      assetVersionId: string;
                      parentId: string | null;
                      authorName?: string | null;
                      guestName: string | null;
                      timecodeMs: number | null;
                      frameNumber: number | null;
                      body: string;
                      annotationJson: MockComment["annotationJson"];
                      isResolved: boolean;
                      createdAt: string;
                    }>;
                  })
                : { comments: [] };

              const mappedComments: MockComment[] = cData.comments.map((c) => {
                const displayAuthor = c.authorName ?? c.guestName ?? "Guest";
                const initials = displayAuthor
                  .split(/\s+/)
                  .map((p) => p[0] ?? "")
                  .join("")
                  .slice(0, 2)
                  .toUpperCase();
                return {
                  id: c.id,
                  assetVersionId: c.assetVersionId,
                  parentId: c.parentId,
                  authorName: displayAuthor,
                  authorInitials: initials || "GU",
                  isGuest: Boolean(c.guestName && !c.authorName),
                  timecodeMs: c.timecodeMs,
                  frameNumber: c.frameNumber,
                  body: c.body,
                  annotationJson: c.annotationJson,
                  isResolved: c.isResolved,
                  createdAt: new Date(c.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  }),
                };
              });

              setLiveCommentsByVersion((prev) => ({
                ...prev,
                [verId]: mappedComments,
              }));

              const asset: MockAsset = {
                id: item.id,
                projectId: item.projectId,
                folderId: item.folderId,
                title: item.title,
                reviewStatus: item.reviewStatus,
                activeVersionId: verId,
                commentCount: mappedComments.length,
                uploadedBy: "Studio",
                createdAtLabel: new Date(item.createdAt).toLocaleDateString(),
                versions: [
                  {
                    id: verId,
                    versionNumber: 1,
                    videoUrl: signedVideo.url,
                    posterUrl: signedPoster.url,
                    spriteUrl: signedSprite.url,
                    sizeBytes: 0,
                    durationMs: 0,
                    fpsNum: 30,
                    fpsDen: 1,
                    isVfr: false,
                    dropFrame: false,
                    width: 1920,
                    height: 1080,
                    uploadedBy: "Studio",
                    createdAt: item.createdAt,
                  },
                ],
              };
              return asset;
            })
        );
        setSharedAssets(hydrated);
        if (hydrated.length === 1) {
          setSelectedAssetId(hydrated[0]!.id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Share link unavailable");
    } finally {
      setLoading(false);
    }
  }, [isDemo, token]);

  useEffect(() => {
    void loadShareView();
  }, [loadShareView]);

  if (isDemo && !guestName) {
    return (
      <PasswordGate
        projectName={MOCK_PROJECT.name}
        demoPassword={DEMO_PASSWORD}
        onUnlock={setGuestName}
      />
    );
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas text-text-secondary">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-accent" />
        <span className="text-xs">Loading shared review room...</span>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-danger-bg text-danger-fg">
          <AlertCircle className="h-5 w-5" />
        </div>
        <h1 className="text-sm font-semibold text-text-primary">
          Share link unavailable
        </h1>
        <p className="mt-1 max-w-sm text-xs text-text-secondary">{error}</p>
      </main>
    );
  }

  if (!isDemo && requiresPassword) {
    const handleLiveVerify = async (e: React.FormEvent) => {
      e.preventDefault();
      setVerifyError(null);
      const res = await fetch(`/api/share/${encodeURIComponent(token)}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password: pwInput,
          guestName: nameInput.trim() || "Guest Reviewer",
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setVerifyError(err.error ?? "Incorrect password.");
        return;
      }
      setGuestName(nameInput.trim() || "Guest Reviewer");
      await loadShareView();
    };

    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <form
          onSubmit={(e) => void handleLiveVerify(e)}
          className="w-full max-w-sm space-y-3.5 rounded-xl border border-border-strong bg-sidebar p-6 shadow-2xl"
        >
          <h1 className="text-sm font-semibold text-text-primary">
            {projectName}
          </h1>
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Your Name (optional)"
            aria-label="Your Name (optional)"
            className="h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
          <input
            type="password"
            required
            value={pwInput}
            onChange={(e) => setPwInput(e.target.value)}
            placeholder="Review Password"
            aria-label="Review Password"
            className="h-9 w-full rounded-md border border-border-subtle bg-surface px-3 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
          {verifyError ? (
            <div
              role="alert"
              className="rounded-md bg-danger-bg px-3 py-2 text-xs text-danger-fg"
            >
              {verifyError}
            </div>
          ) : null}
          <button
            type="submit"
            className="h-9 w-full rounded-md bg-cta text-xs font-semibold text-cta-ink hover:bg-cta-hover"
          >
            Enter Review Room
          </button>
        </form>
      </main>
    );
  }

  const selectedAsset =
    sharedAssets.find((a) => a.id === selectedAssetId) ?? null;

  // Player View for a selected shared clip
  if (selectedAsset) {
    const activeVerId = selectedAsset.activeVersionId;
    const initialComments = isDemo
      ? MOCK_COMMENTS
      : liveCommentsByVersion[activeVerId] ?? [];

    return (
      <div className="flex h-screen flex-col bg-canvas">
        {sharedAssets.length > 1 ? (
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-border-subtle bg-sidebar px-4">
            <button
              type="button"
              onClick={() => setSelectedAssetId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Shared Clips ({sharedAssets.length})
            </button>

            <div className="flex items-center gap-2">
              {allowDownloads ? (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch("/api/media/sign", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        assetVersionId: activeVerId,
                        kind: "download",
                      }),
                    });
                    if (res.ok) {
                      const d = (await res.json()) as { url: string };
                      window.open(d.url, "_blank", "noopener,noreferrer");
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded bg-surface px-2.5 py-1 text-xs text-text-primary hover:bg-surface-hover"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              ) : null}
              <span className="text-xs text-text-muted">
                Reviewing as <strong className="text-text-primary">{guestName ?? "Guest"}</strong>
              </span>
            </div>
          </div>
        ) : null}

        <div className="min-h-0 flex-1">
          <ReviewPlayer
            key={selectedAsset.id}
            asset={selectedAsset}
            initialComments={allowComments ? initialComments : []}
            guestMode
            guestName={guestName ?? "Guest"}
            allowComments={allowComments}
            onPersistComment={
              isDemo
                ? undefined
                : async (input) => {
                    const res = await fetch(
                      `/api/versions/${input.versionId}/comments`,
                      {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          body: input.body,
                          parentId: input.parentId,
                          timecodeMs: input.timecodeMs,
                          frameNumber: input.frameNumber,
                          guestName: guestName ?? "Guest Reviewer",
                          annotationJson:
                            input.shapes.length > 0
                              ? { version: 1, shapes: input.shapes }
                              : null,
                        }),
                      }
                    );
                    if (!res.ok) return null;
                    const data = (await res.json()) as {
                      comment: {
                        id: string;
                        assetVersionId: string;
                        parentId: string | null;
                        guestName: string | null;
                        timecodeMs: number | null;
                        frameNumber: number | null;
                        body: string;
                        annotationJson: MockComment["annotationJson"];
                        isResolved: boolean;
                      };
                    };
                    return {
                      id: data.comment.id,
                      assetVersionId: data.comment.assetVersionId,
                      parentId: data.comment.parentId,
                      authorName:
                        data.comment.guestName ?? guestName ?? "Guest",
                      authorInitials: (guestName ?? "G")
                        .slice(0, 2)
                        .toUpperCase(),
                      isGuest: true,
                      timecodeMs: data.comment.timecodeMs,
                      frameNumber: data.comment.frameNumber,
                      body: data.comment.body,
                      annotationJson: data.comment.annotationJson,
                      isResolved: data.comment.isResolved,
                      createdAt: "Just now",
                    };
                  }
            }
          />
        </div>
      </div>
    );
  }

  // Multi-Clip Guest Deck Grid View
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="flex h-14 items-center justify-between border-b border-border-subtle bg-sidebar px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-cta text-cta-ink">
            <Clapperboard className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              {BRAND.name} Client Review
            </p>
            <h1 className="text-sm font-semibold text-text-primary">
              {projectName}
            </h1>
          </div>
        </div>

        <span className="text-xs text-text-secondary">
          {sharedAssets.length}{" "}
          {sharedAssets.length === 1 ? "Clip" : "Clips"} · Guest:{" "}
          <strong className="text-text-primary">{guestName ?? "Reviewer"}</strong>
        </span>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 p-6">
        {sharedAssets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-strong bg-surface/50 px-6 py-16 text-center text-xs text-text-secondary">
            No clips shared in this review link yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {sharedAssets.map((asset) => {
              const active =
                asset.versions.find((v) => v.id === asset.activeVersionId) ??
                asset.versions[0];
              if (!active) return null;
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => setSelectedAssetId(asset.id)}
                  className="group flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface text-left shadow-md shadow-black/40 transition-all hover:border-accent hover:bg-surface-hover"
                >
                  <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-b border-border-subtle bg-media">
                    {active.posterUrl ? (
                      <img
                        src={active.posterUrl}
                        alt={asset.title}
                        loading="lazy"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <Film className="h-7 w-7 text-text-muted opacity-60" />
                    )}
                    <div className="absolute bottom-2 left-2 flex items-center gap-1.5">
                      <span className="rounded bg-canvas/85 px-1.5 py-0.5 font-mono text-[10px] text-text-primary">
                        {formatShortDuration(active.durationMs)}
                      </span>
                      {asset.commentCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded bg-canvas/85 px-1.5 py-0.5 font-mono text-[10px] text-accent">
                          <MessageSquare className="h-2.5 w-2.5" />
                          {asset.commentCount}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col justify-between gap-2 px-3.5 py-3">
                    <p className="truncate text-[13px] font-semibold text-text-primary group-hover:text-accent">
                      {asset.title}
                    </p>
                    <div className="flex items-center justify-between border-t border-border-subtle pt-2">
                      <StatusPill status={asset.reviewStatus} readOnly />
                      <span className="font-mono text-[11px] text-text-muted">
                        {formatAspectRatio(active.width, active.height)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
