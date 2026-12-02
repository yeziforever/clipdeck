"use client";

import { useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  CheckCircle2,
  Circle,
  Download,
  MessageSquare,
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
import type { MockComment } from "@/lib/mock/data";
import {
  createCommentSchema,
  type AnnotationShape,
} from "@/lib/schemas/annotation";
import {
  formatTimeDisplay,
  type RationalFps,
  type TimecodeDisplayMode,
} from "@/lib/timecode";

interface CommentSidebarProps {
  assetTitle?: string;
  comments: MockComment[];
  activeCommentId: string | null;
  currentTimeSec: number;
  currentFrame: number;
  fps: RationalFps;
  dropFrame: boolean;
  isVfr: boolean;
  displayMode: TimecodeDisplayMode;
  draftShapes: AnnotationShape[];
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
  onClearDraftShapes: () => void;
}

export function CommentSidebar({
  assetTitle = "ClipDeck",
  comments,
  activeCommentId,
  currentTimeSec,
  currentFrame,
  fps,
  dropFrame,
  isVfr,
  displayMode,
  draftShapes,
  guestMode = false,
  guestName,
  onSelectComment,
  onSubmitComment,
  onToggleResolve,
  onClearDraftShapes,
}: CommentSidebarProps) {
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
      className="flex h-[420px] w-full shrink-0 flex-col border-t border-border-subtle bg-sidebar lg:h-full lg:w-[340px] lg:border-l lg:border-t-0"
    >
      {/* Header & Filter */}
      <div className="flex items-center justify-between border-b border-border-subtle px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-text-secondary" />
          <h2 className="text-xs font-semibold text-text-primary">
            Comments ({rootComments.length})
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-md bg-surface p-0.5 text-[11px]">
            {(["all", "open", "resolved"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded px-2 py-0.5 capitalize transition-colors ${
                  filter === tab
                    ? "bg-surface-hover font-medium text-text-primary"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                aria-label="Export comments"
                title="Export markers (CSV / DaVinci Resolve / Premiere EDL)"
                className="flex h-6 w-6 items-center justify-center rounded-md bg-surface text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={4}
                className="z-50 min-w-[196px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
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
      </div>

      {/* Comment Thread List */}
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {rootComments.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border-subtle px-4 py-10 text-center">
            <p className="text-xs font-medium text-text-secondary">
              No comments yet
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              Pause on any frame, draw an annotation, or leave a note below.
            </p>
          </div>
        ) : (
          rootComments.map((comment) => {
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
                className={`rounded-lg border p-3 transition-colors ${
                  isActive
                    ? "border-accent bg-surface-hover"
                    : "border-border-subtle bg-surface hover:border-border-strong"
                } ${comment.isResolved ? "opacity-65" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectComment(comment)}
                    className="flex items-center gap-2 text-left"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft font-mono text-[10px] font-semibold text-accent">
                      {comment.authorInitials}
                    </span>
                    <div>
                      <p className="text-xs font-medium text-text-primary">
                        {comment.authorName}
                        {comment.isGuest ? (
                          <span className="ml-1.5 rounded bg-canvas px-1 py-0.5 text-[9px] text-text-muted">
                            Guest
                          </span>
                        ) : null}
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px] text-text-secondary">
                        <span className="font-mono font-medium text-accent">
                          {tcLabel}
                        </span>
                        {comment.annotationJson ? (
                          <span
                            title="Includes frame annotation"
                            className="inline-flex items-center gap-0.5 text-text-muted"
                          >
                            <PenTool className="h-2.5 w-2.5" />
                            {comment.annotationJson.shapes.length}
                          </span>
                        ) : null}
                        <span>• {comment.createdAt}</span>
                      </div>
                    </div>
                  </button>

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

                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-text-primary">
                  {comment.body}
                </p>

                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTo(comment);
                      onClearDraftShapes();
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-text-secondary hover:text-text-primary"
                  >
                    <Reply className="h-3 w-3" />
                    Reply
                  </button>
                </div>

                {/* Threaded Replies */}
                {replies.length > 0 ? (
                  <div className="mt-2.5 space-y-2 border-l border-border-strong pl-2.5">
                    {replies.map((reply) => (
                      <div key={reply.id} className="text-xs">
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span className="font-medium text-text-primary">
                            {reply.authorName}
                          </span>
                          <span className="text-text-muted">
                            • {reply.createdAt}
                          </span>
                        </div>
                        <p className="mt-0.5 text-text-secondary">
                          {reply.body}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-border-subtle bg-canvas p-3"
      >
        {replyTo ? (
          <div className="mb-2 flex items-center justify-between rounded bg-surface px-2.5 py-1 text-[11px] text-text-secondary">
            <span className="truncate">
              Replying to{" "}
              <strong className="text-text-primary">{replyTo.authorName}</strong>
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
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded bg-accent-soft px-2 py-0.5 font-mono font-medium text-accent">
              @ {currentTcLabel}
            </span>
            {draftShapes.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-text-secondary">
                <PenTool className="h-3 w-3 text-accent" />
                {draftShapes.length}{" "}
                {draftShapes.length === 1 ? "shape" : "shapes"} attached
                <button
                  type="button"
                  onClick={onClearDraftShapes}
                  className="text-text-muted underline hover:text-text-primary"
                >
                  Clear
                </button>
              </span>
            ) : null}
          </div>
        )}

        <textarea
          rows={2}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={
            replyTo
              ? "Write a reply..."
              : "Leave frame-pinned feedback..."
          }
          aria-label="Comment text"
          className="w-full resize-none rounded-md border border-border-subtle bg-surface p-2 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
        />

        {formError ? (
          <p role="alert" className="mt-1 text-[11px] text-danger-fg">
            {formError}
          </p>
        ) : null}

        <div className="mt-2 flex items-center justify-between">
          <span className="text-[10px] text-text-muted">
            {guestMode ? `Commenting as ${guestName ?? "Guest"}` : "Space: Play • ←/→: ±1f"}
          </span>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-md bg-cta px-3 py-1.5 text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
          >
            <Send className="h-3 w-3" />
            Post
          </button>
        </div>
      </form>
    </aside>
  );
}
