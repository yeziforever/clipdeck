"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import {
  MOCK_ASSETS,
  MOCK_COMMENTS,
  MOCK_PROJECT,
  type MockAsset,
  type MockComment,
  type ReviewStatus,
} from "@/lib/mock/data";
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
  const [projectName, setProjectName] = useState(MOCK_PROJECT.name);
  const [requiresPassword, setRequiresPassword] = useState(true);
  const [liveAsset, setLiveAsset] = useState<MockAsset | null>(null);
  const [liveComments, setLiveComments] = useState<MockComment[]>([]);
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

      if (!data.requiresPassword && data.assets[0]?.activeVersionId) {
        const first = data.assets[0];
        const verId = first.activeVersionId!;
        const signRes = await fetch("/api/media/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assetVersionId: verId, kind: "video" }),
        });
        const signed = signRes.ok
          ? ((await signRes.json()) as { url: string })
          : { url: "" };

        const cRes = await fetch(`/api/versions/${verId}/comments`);
        const cData = cRes.ok
          ? ((await cRes.json()) as {
              comments: Array<{
                id: string;
                assetVersionId: string;
                parentId: string | null;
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

        setLiveComments(
          cData.comments.map((c) => ({
            id: c.id,
            assetVersionId: c.assetVersionId,
            parentId: c.parentId,
            authorName: c.guestName ?? "Editor",
            authorInitials: (c.guestName ?? "ED").slice(0, 2).toUpperCase(),
            isGuest: Boolean(c.guestName),
            timecodeMs: c.timecodeMs,
            frameNumber: c.frameNumber,
            body: c.body,
            annotationJson: c.annotationJson,
            isResolved: c.isResolved,
            createdAt: new Date(c.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
          }))
        );

        setLiveAsset({
          id: first.id,
          projectId: first.projectId,
          folderId: first.folderId,
          title: first.title,
          reviewStatus: first.reviewStatus,
          activeVersionId: verId,
          commentCount: cData.comments.length,
          uploadedBy: "Studio",
          createdAtLabel: new Date(first.createdAt).toLocaleDateString(),
          versions: [
            {
              id: verId,
              versionNumber: 1,
              videoUrl: signed.url,
              posterUrl: "",
              spriteUrl: "",
              sizeBytes: 0,
              durationMs: 0,
              fpsNum: 30,
              fpsDen: 1,
              isVfr: false,
              dropFrame: false,
              width: 1920,
              height: 1080,
              uploadedBy: "Studio",
              createdAt: first.createdAt,
            },
          ],
        });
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

  if (isDemo) {
    if (!guestName) {
      return (
        <PasswordGate
          projectName={MOCK_PROJECT.name}
          demoPassword={DEMO_PASSWORD}
          onUnlock={setGuestName}
        />
      );
    }
    return (
      <ReviewPlayer
        asset={MOCK_ASSETS[0]!}
        initialComments={MOCK_COMMENTS}
        guestMode
        guestName={guestName}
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

  if (requiresPassword) {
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
            required
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Your Name"
            aria-label="Your Name"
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

  if (!liveAsset) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas text-xs text-text-secondary">
        No clips shared in this review link yet.
      </main>
    );
  }

  return (
    <ReviewPlayer
      asset={liveAsset}
      initialComments={liveComments}
      guestMode
      guestName={guestName ?? "Guest Reviewer"}
      onPersistComment={async (input) => {
        const res = await fetch(`/api/versions/${input.versionId}/comments`, {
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
        });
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
          authorName: data.comment.guestName ?? guestName ?? "Guest",
          authorInitials: (guestName ?? "G").slice(0, 2).toUpperCase(),
          isGuest: true,
          timecodeMs: data.comment.timecodeMs,
          frameNumber: data.comment.frameNumber,
          body: data.comment.body,
          annotationJson: data.comment.annotationJson,
          isResolved: data.comment.isResolved,
          createdAt: "Just now",
        };
      }}
    />
  );
}
