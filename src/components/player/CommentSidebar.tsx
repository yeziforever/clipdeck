"use client";

import { useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  CheckCircle2,
  Circle,
  Download,
  PenTool,
  Reply,
  Send,
  X,
} from "lucide-react";
import {
  downloadTextFile,
  exportCommentsToCsv,
  exportCommentsToEdl,
} from "@/lib/export/markers";
import type { MockComment, ReviewStatus } from "@/lib/mock/data";
import { formatAspectRatio } from "@/lib/projection";
import {
  createCommentSchema,
  type AnnotationShape,
} from "@/lib/schemas/annotation";
import {
  formatShortDuration,
  formatTimeDisplay,
  type RationalFps,
  type TimecodeDisplayMode,
} from "@/lib/timecode";

export interface AssetFieldMeta {
  reviewStatus: ReviewStatus;
  width: number;
  height: number;
  durationMs: number;
  sizeBytes: number;
  fpsLabel: string;
  versionNumber: number;
  uploadedBy: string;
}

interface CommentSidebarProps {
  assetTitle?: string;
  fieldMeta?: AssetFieldMeta;
  comments: MockComment[];
  activeCommentId: string | null;
  currentTimeSec: number;
  currentFrame: number;
  fps: RationalFps;
  dropFrame: boolean;
  isVfr: boolean;
  displayMode: TimecodeDisplayMode;
  draftShapes: AnnotationShape[];
  isAnnotating?: boolean;
  guestMode?: boolean;
  guestName?: string;
  onSelectComment: (comment: MockComment) => void;
  onSubmitComment: (input: {
    body: string;
    parentId: string | null;
    timecodeMs: number | null;
    frameNumber: number | null;
    shapes: AnnotationShape[];
  }) => void;
  onToggleResolve: (commentId: string) => void;
  onToggleAnnotate?: () => void;
  onClearDraftShapes: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
  if (bytes >= 1_000_000) return `${Math.round(bytes / 1_000_000)} MB`;
  return `${Math.round(bytes / 1_000)} KB`;
}

const STATUS_LABELS: Record<ReviewStatus, string> = {
  needs_review: "Needs Review",
  in_progress: "In Progress",
  revisions: "Revisions",
  approved: "Approved",
};

export function CommentSidebar({
  assetTitle = "ClipDeck",
  fieldMeta,
  comments,
  activeCommentId,
  currentTimeSec,
  currentFrame,
  fps,
  dropFrame,
  isVfr,
  displayMode,
  draftShapes,
  isAnnotating = false,
  guestMode = false,
  guestName,
  onSelectComment,
  onSubmitComment,
  onToggleResolve,
  onToggleAnnotate,
  onClearDraftShapes,
}: CommentSidebarProps) {
  const [sidebarTab, setSidebarTab] = useState<"comments" | "fields">(
    "comments"
  );
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<MockComment | null>(null);
  const [filter, setFilter] = useState<"all" | "open" | "resolved">("all");
  const [formError, setFormError] = useState<string | null>(null);

  const rootComments = comments
    .filter((c) => c.parentId === null)
    .filter((c) => {
      if (filter === "open") return !c.isResolved;
      if (filter === "resolved") return c.isResolved;
      return true;
    })
    .sort((a, b) => (a.timecodeMs ?? 0) - (b.timecodeMs ?? 0));

  const repliesByParent = new Map<string, MockComment[]>();
  for (const c of comments) {
    if (c.parentId) {
      const existing = repliesByParent.get(c.parentId) ?? [];
      existing.push(c);
      repliesByParent.set(c.parentId, existing);
    }
  }

  const currentTcLabel = formatTimeDisplay({
    timeSec: currentTimeSec,
    fps,
    dropFrame,
    isVfr,
    mode: displayMode,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isReply = replyTo !== null;
    const payload = {
      body,
      parentId: replyTo ? replyTo.id : null,
      timecodeMs: isReply ? null : Math.round(currentTimeSec * 1000),
      frameNumber: isReply || isVfr ? null : currentFrame,
      annotationJson:
        !isReply && draftShapes.length > 0
          ? { version: 1 as const, shapes: draftShapes }
          : null,
      guestName: guestMode ? guestName : undefined,
    };

    const parsed = createCommentSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Invalid comment");
      return;
    }

    setFormError(null);
    onSubmitComment({
      body: parsed.data.body,
      parentId: replyTo ? replyTo.id : null,
      timecodeMs: isReply ? null : Math.round(currentTimeSec * 1000),
      frameNumber: isReply || isVfr ? null : currentFrame,
      shapes: isReply ? [] : draftShapes,
    });
    setBody("");
    setReplyTo(null);
  };

  return (
    <aside
      aria-label="Comments and annotations"
      className="flex h-[440px] w-full shrink-0 flex-col border-t border-border-subtle bg-sidebar lg:h-full lg:w-[384px] lg:border-l lg:border-t-0"
    >
      {/* Top Segmented Tabs: Comments | Fields */}
      <div className="shrink-0 border-b border-border-subtle px-3.5 pb-2.5 pt-3">
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-canvas p-1">
          <button
            type="button"
            onClick={() => setSidebarTab("comments")}
            className={`rounded-md py-1.5 text-[13px] font-medium transition-colors ${
              sidebarTab === "comments"
                ? "bg-surface text-text-primary shadow-xs"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            Comments ({rootComments.length})
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab("fields")}
            className={`rounded-md py-1.5 text-[13px] font-medium transition-colors ${
              sidebarTab === "fields"
                ? "bg-surface text-text-primary shadow-xs"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            Fields
          </button>
        </div>
      </div>

      {sidebarTab === "fields" ? (
        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-[13px]">
          <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
            Clip Metadata
          </p>
          <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface">
            {[
              [
                "Review Status",
                fieldMeta ? STATUS_LABELS[fieldMeta.reviewStatus] : "—",
              ],
              [
                "Resolution",
                fieldMeta && fieldMeta.width > 0
                  ? `${fieldMeta.width} × ${fieldMeta.height}`
                  : "—",
              ],
              [
                "Aspect Ratio",
                fieldMeta
                  ? formatAspectRatio(fieldMeta.width, fieldMeta.height)
                  : "—",
              ],
              ["Frame Rate", fieldMeta?.fpsLabel ?? "—"],
              [
                "Duration",
                fieldMeta ? formatShortDuration(fieldMeta.durationMs) : "—",
              ],
              ["File Size", fieldMeta ? formatBytes(fieldMeta.sizeBytes) : "—"],
              [
                "Version",
                fieldMeta ? `v${fieldMeta.versionNumber}` : "v1",
              ],
              ["Uploaded By", fieldMeta?.uploadedBy ?? "Studio Member"],
            ].map(([label, val]) => (
              <div
                key={label}
                className="flex items-center justify-between px-3.5 py-3"
              >
                <span className="text-text-secondary">{label}</span>
                <span className="text-xs font-medium tabular-nums text-text-primary">
                  {val}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Sub-header: Filter + Export */}
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
            <div className="flex items-center gap-1 text-[13px]">
              {(["all", "open", "resolved"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`rounded-md px-2.5 py-1 capitalize transition-colors ${
                    filter === tab
                      ? "bg-surface font-medium text-text-primary"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  {tab === "all" ? "All comments" : tab}
                </button>
              ))}
            </div>

            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  aria-label="Export comments"
                  title="Export markers (CSV / DaVinci Resolve / Premiere EDL)"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
                >
                  <Download className="h-4 w-4" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={4}
                  className="animate-menu-in z-50 min-w-[196px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
                >
                  <DropdownMenu.Item
                    onSelect={() => {
                      const csv = exportCommentsToCsv(comments, fps, dropFrame);
                      downloadTextFile(
                        `${assetTitle.replace(/\.[^.]+$/, "")}-comments.csv`,
                        csv,
                        "text/csv;charset=utf-8"
                      );
                    }}
                    className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                  >
                    Export CSV (Premiere / Sheet)
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onSelect={() => {
                      const edl = exportCommentsToEdl(
                        comments,
                        assetTitle,
                        fps,
                        dropFrame
                      );
                      downloadTextFile(
                        `${assetTitle.replace(/\.[^.]+$/, "")}-markers.edl`,
                        edl,
                        "text/plain;charset=utf-8"
                      );
                    }}
                    className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                  >
                    Export EDL (DaVinci Resolve)
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>

          {/* Comment Thread List */}
          <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {rootComments.length === 0 ? (
              <div className="flex h-full min-h-[160px] flex-col items-center justify-center px-4 text-center">
                <p className="text-sm font-medium text-text-secondary">
                  No comments yet
                </p>
                <p className="mt-1.5 max-w-[240px] text-xs leading-relaxed text-text-muted">
                  Pause on any frame, click the brush icon to draw, or leave a
                  timecoded note below.
                </p>
              </div>
            ) : (
              rootComments.map((comment, idx) => {
                const isActive = comment.id === activeCommentId;
                const replies = repliesByParent.get(comment.id) ?? [];
                const tcLabel =
                  comment.timecodeMs !== null
                    ? formatTimeDisplay({
                        timeSec: comment.timecodeMs / 1000,
                        fps,
                        dropFrame,
                        isVfr,
                        mode: displayMode,
                      })
                    : "General";

                return (
                  <div
                    key={comment.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isActive
                        ? "border-accent/80 bg-surface-hover"
                        : "border-border-subtle bg-surface/80 hover:border-border-strong hover:bg-surface"
                    } ${comment.isResolved ? "opacity-60" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectComment(comment)}
                        className="flex min-w-0 items-center gap-2.5 text-left"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cta/20 text-[11px] font-bold text-accent">
                          {comment.authorInitials}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-[13.5px] font-semibold text-text-primary">
                              {comment.authorName}
                            </p>
                            {comment.isGuest ? (
                              <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] text-text-muted">
                                Guest
                              </span>
                            ) : null}
                            <span className="text-xs text-text-muted">
                              {comment.createdAt}
                            </span>
                          </div>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs tabular-nums text-text-muted">
                          #{idx + 1}
                        </span>
                        {!guestMode ? (
                          <button
                            type="button"
                            onClick={() => onToggleResolve(comment.id)}
                            title={
                              comment.isResolved
                                ? "Reopen comment"
                                : "Resolve comment"
                            }
                            aria-label={
                              comment.isResolved
                                ? "Reopen comment"
                                : "Resolve comment"
                            }
                            className="rounded p-0.5 text-text-muted transition-colors hover:text-text-primary"
                          >
                            {comment.isResolved ? (
                              <CheckCircle2 className="h-4 w-4 text-accent" />
                            ) : (
                              <Circle className="h-4 w-4" />
                            )}
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {/* Timecode Pill + Body */}
                    <div className="mt-2.5 pl-9">
                      <div className="mb-1.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectComment(comment)}
                          className="rounded bg-accent-soft px-2 py-0.5 text-xs font-semibold tabular-nums text-accent transition-opacity hover:opacity-85"
                        >
                          {tcLabel}
                        </button>
                        {comment.annotationJson ? (
                          <span
                            title="Includes frame annotation"
                            className="inline-flex items-center gap-1 text-xs text-text-muted"
                          >
                            <PenTool className="h-3 w-3" />
                            {comment.annotationJson.shapes.length}
                          </span>
                        ) : null}
                      </div>

                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-text-primary">
                        {comment.body}
                      </p>

                      <div className="mt-2.5 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTo(comment);
                            onClearDraftShapes();
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-text-muted transition-colors hover:text-text-primary"
                        >
                          <Reply className="h-3.5 w-3.5" />
                          Reply
                        </button>
                      </div>

                      {/* Threaded Replies */}
                      {replies.length > 0 ? (
                        <div className="mt-3 space-y-2.5 border-l border-border-strong pl-3">
                          {replies.map((reply) => (
                            <div key={reply.id} className="text-[13px]">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-semibold text-text-primary">
                                  {reply.authorName}
                                </span>
                                <span className="text-text-muted">
                                  {reply.createdAt}
                                </span>
                              </div>
                              <p className="mt-0.5 leading-relaxed text-text-secondary">
                                {reply.body}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Sleek Elevated Composer Card */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 border-t border-border-subtle bg-sidebar p-3.5"
          >
            <div className="rounded-xl border border-border-subtle bg-surface p-3.5 transition-colors focus-within:border-accent/70">
              {replyTo ? (
                <div className="mb-2 flex items-center justify-between rounded-md bg-canvas px-2.5 py-1.5 text-xs text-text-secondary">
                  <span className="truncate">
                    Replying to{" "}
                    <strong className="text-text-primary">
                      {replyTo.authorName}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    aria-label="Cancel reply"
                    className="text-text-muted hover:text-text-primary"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="mb-2.5 flex items-center justify-between text-xs">
                  <span className="rounded bg-accent-soft px-2 py-0.5 text-xs font-semibold tabular-nums text-accent">
                    {currentTcLabel}
                  </span>
                  {draftShapes.length > 0 ? (
                    <span className="inline-flex items-center gap-1 text-xs text-text-secondary">
                      <PenTool className="h-3 w-3 text-accent" />
                      {draftShapes.length}
                      <button
                        type="button"
                        onClick={onClearDraftShapes}
                        className="ml-0.5 text-text-muted underline hover:text-text-primary"
                      >
                        Clear
                      </button>
                    </span>
                  ) : null}
                </div>
              )}

              <textarea
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder={
                  replyTo ? "Write a reply..." : "Leave your comment..."
                }
                aria-label="Comment text"
                className="min-h-[92px] w-full resize-none bg-transparent text-sm leading-relaxed text-text-primary placeholder:text-text-muted focus:outline-none"
              />

              {formError ? (
                <p role="alert" className="mt-1 text-xs text-danger-fg">
                  {formError}
                </p>
              ) : null}

              <div className="mt-2.5 flex items-center justify-between border-t border-border-subtle pt-2.5">
                <div className="flex items-center gap-1.5">
                  {onToggleAnnotate && !replyTo ? (
                    <button
                      type="button"
                      onClick={onToggleAnnotate}
                      title="Draw frame annotation"
                      aria-label="Toggle annotation tools"
                      aria-pressed={isAnnotating}
                      className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                        isAnnotating || draftShapes.length > 0
                          ? "bg-accent-soft text-accent"
                          : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                      }`}
                    >
                      <PenTool className="h-4 w-4" />
                    </button>
                  ) : null}
                  <span className="text-xs text-text-muted">
                    {guestMode
                      ? guestName ?? "Guest"
                      : "Ctrl+Enter to send"}
                  </span>
                </div>

                <button
                  type="submit"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-cta px-3.5 text-[13px] font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
                >
                  <Send className="h-3.5 w-3.5" />
                  Post
                </button>
              </div>
            </div>
          </form>
        </>
      )}
    </aside>
  );
}
