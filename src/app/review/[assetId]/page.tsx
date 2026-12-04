"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import {
  MOCK_ASSETS,
  MOCK_COMMENTS,
  MOCK_PROJECT,
  type MockAsset,
  type MockComment,
  type ReviewStatus,
} from "@/lib/mock/data";
import { getLocalSessionAsset } from "@/lib/mock/local-session-store";
import type { AnnotationPayload } from "@/lib/schemas/annotation";
import { ReviewPlayer } from "@/components/player/ReviewPlayer";
import { ShareModal } from "@/components/share/ShareModal";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ApiCommentRow {
  id: string;
  assetVersionId: string;
  parentId: string | null;
  authorUserId: string | null;
  authorName?: string | null;
  guestName: string | null;
  timecodeMs: number | null;
  frameNumber: number | null;
  body: string;
  annotationJson: AnnotationPayload | null;
  isResolved: boolean;
  createdAt: string;
}

function mapApiComment(row: ApiCommentRow): MockComment {
  const authorName = row.authorName ?? row.guestName ?? "Studio Member";
  const initials = authorName
    .split(/\s+/)
    .map((p) => p[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return {
    id: row.id,
    assetVersionId: row.assetVersionId,
    parentId: row.parentId,
    authorName,
    authorInitials: initials || "SM",
    isGuest: Boolean(row.guestName),
    timecodeMs: row.timecodeMs,
    frameNumber: row.frameNumber,
    body: row.body,
    annotationJson: row.annotationJson,
    isResolved: row.isResolved,
    createdAt: new Date(row.createdAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

export default function ReviewAssetPage() {
  const router = useRouter();
  const params = useParams<{ assetId: string }>();
  const searchParams = useSearchParams();
  const assetId = params.assetId;
  const workspaceId = searchParams.get("workspaceId");
  const isLiveUuid = UUID_RE.test(assetId) && Boolean(workspaceId);

  const [shareOpen, setShareOpen] = useState(false);
  const [liveAsset, setLiveAsset] = useState<MockAsset | null>(null);
  const [liveComments, setLiveComments] = useState<MockComment[]>([]);
  const [loading, setLoading] = useState(isLiveUuid);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLiveUuid || !workspaceId) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/assets/${assetId}?workspaceId=${encodeURIComponent(workspaceId)}`
        );
        if (res.status === 401) {
          const next = `/review/${assetId}?workspaceId=${encodeURIComponent(workspaceId)}`;
          router.replace(`/login?next=${encodeURIComponent(next)}`);
          return;
        }
        if (!res.ok) {
          throw new Error(`Could not load asset (${res.status})`);
        }
        const data = (await res.json()) as {
          asset: {
            id: string;
            projectId: string;
            folderId: string | null;
            title: string;
            reviewStatus: ReviewStatus;
            activeVersionId: string | null;
            createdAt: string;
          };
          versions: Array<{
            id: string;
            versionNumber: number;
            videoUrl: string | null;
            proxyUrl?: string | null;
            posterUrl: string | null;
            spriteUrl: string | null;
            sizeBytes: number;
            durationMs: number;
            fpsNum: number;
            fpsDen: number;
            isVfr: boolean;
            dropFrame: boolean;
            width: number;
            height: number;
            createdAt: string;
          }>;
          comments?: ApiCommentRow[];
        };

        const activeVersionId =
          data.asset.activeVersionId ?? data.versions[0]?.id ?? "";

        let fetchedComments: MockComment[] = Array.isArray(data.comments)
          ? data.comments.map(mapApiComment)
          : [];
        if (!Array.isArray(data.comments) && activeVersionId) {
          const cRes = await fetch(
            `/api/versions/${activeVersionId}/comments?workspaceId=${encodeURIComponent(workspaceId)}`
          );
          if (cRes.ok) {
            const cData = (await cRes.json()) as { comments: ApiCommentRow[] };
            fetchedComments = cData.comments.map(mapApiComment);
          }
        }

        if (cancelled) return;
        setLiveAsset({
          id: data.asset.id,
          projectId: data.asset.projectId,
          folderId: data.asset.folderId,
          title: data.asset.title,
          reviewStatus: data.asset.reviewStatus,
          activeVersionId,
          commentCount: fetchedComments.length,
          uploadedBy: "Studio Member",
          createdAtLabel: new Date(data.asset.createdAt).toLocaleDateString(),
          versions: data.versions.map((v) => ({
            id: v.id,
            versionNumber: v.versionNumber,
            videoUrl: v.videoUrl ?? "",
            proxyUrl: v.proxyUrl ?? null,
            posterUrl: v.posterUrl ?? "",
            spriteUrl: v.spriteUrl ?? "",
            sizeBytes: v.sizeBytes,
            durationMs: v.durationMs,
            fpsNum: v.fpsNum,
            fpsDen: v.fpsDen,
            isVfr: v.isVfr,
            dropFrame: v.dropFrame,
            width: v.width || 1920,
            height: v.height || 1080,
            uploadedBy: "Studio Member",
            createdAt: v.createdAt,
          })),
        });
        setLiveComments(fetchedComments);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load asset");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [assetId, isLiveUuid, workspaceId]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas text-text-secondary">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-accent" />
        <span className="text-xs">Loading review player...</span>
      </main>
    );
  }

  const asset = isLiveUuid
    ? liveAsset
    : MOCK_ASSETS.find((a) => a.id === assetId) ??
      getLocalSessionAsset(assetId);

  if (!asset || error) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-danger-bg text-danger-fg">
          <AlertCircle className="h-5 w-5" />
        </div>
        <h1 className="text-sm font-semibold text-text-primary">
          {error ? "Error loading asset" : "Asset not found"}
        </h1>
        <p className="mt-1 max-w-sm text-xs text-text-secondary">
          {error ??
            "The requested asset does not exist or may have been moved to Recently Deleted."}
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-cta px-3 py-1.5 text-xs font-semibold text-cta-ink hover:bg-cta-hover"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Studio
        </button>
      </main>
    );
  }

  return (
    <div className="h-screen overflow-hidden">
      <ReviewPlayer
        asset={asset}
        initialComments={isLiveUuid ? liveComments : MOCK_COMMENTS}
        backHref={
          isLiveUuid && workspaceId
            ? `/projects/${asset.projectId}?workspaceId=${workspaceId}`
            : `/projects/${asset.projectId}`
        }
        onOpenShareModal={() => setShareOpen(true)}
        onStatusChange={
          isLiveUuid && workspaceId
            ? async (next) => {
                await fetch(`/api/assets/${asset.id}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ workspaceId, reviewStatus: next }),
                });
              }
            : undefined
        }
        onPersistComment={
          isLiveUuid && workspaceId
            ? async (input) => {
                const res = await fetch(
                  `/api/versions/${input.versionId}/comments`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      workspaceId,
                      body: input.body,
                      parentId: input.parentId,
                      timecodeMs: input.timecodeMs,
                      frameNumber: input.frameNumber,
                      annotationJson:
                        input.shapes.length > 0
                          ? { version: 1, shapes: input.shapes }
                          : null,
                    }),
                  }
                );
                if (!res.ok) return null;
                const data = (await res.json()) as { comment: ApiCommentRow };
                return mapApiComment(data.comment);
              }
            : undefined
        }
        onPersistResolve={
          isLiveUuid && workspaceId
            ? async (commentId, isResolved) => {
                await fetch(`/api/comments/${commentId}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ workspaceId, isResolved }),
                });
              }
            : undefined
        }
      />
      <ShareModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        projectName={asset.title}
        workspaceId={isLiveUuid ? workspaceId : null}
        projectId={isLiveUuid ? asset.projectId : null}
        assetIds={isLiveUuid ? [asset.id] : null}
      />
    </div>
  );
}
