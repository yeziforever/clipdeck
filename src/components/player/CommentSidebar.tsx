"use client";

import { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  ArrowDownWideNarrow,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  ListFilter,
  Loader2,
  MoreHorizontal,
  Paperclip,
  PenTool,
  Search,
  Send,
  Smile,
  Timer,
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

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MiB

interface CommentAttachment {
  kind: "image" | "pdf";
  name: string;
  url: string;
}

const ATTACHMENT_TOKEN_RE = /\[\[att:(image|pdf)\|([^|\]]+)\|([^\]]+)\]\]/g;

function parseCommentBody(raw: string): {
  text: string;
  attachments: CommentAttachment[];
} {
  const attachments: CommentAttachment[] = [];
  const text = raw
    .replace(ATTACHMENT_TOKEN_RE, (_match, kind, name, url) => {
      attachments.push({
        kind: kind === "pdf" ? "pdf" : "image",
        name: String(name),
        url: String(url),
      });
      return "";
    })
    .trim();
  return { text, attachments };
}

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
  const [sortOrder, setSortOrder] = useState<"timecode" | "newest">("timecode");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [pinTimestamp, setPinTimestamp] = useState(true);
  const [pendingAttachment, setPendingAttachment] =
    useState<CommentAttachment | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [reactionsByComment, setReactionsByComment] = useState<
    Record<string, Record<string, number>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);
  const attachInputRef = useRef<HTMLInputElement | null>(null);

  const handleAttachmentFileChange = async (file: File) => {
    setFormError(null);
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    const isImg = file.type.startsWith("image/");
    if (!isPdf && !isImg) {
      setFormError("Only photos (PNG, JPG, WebP, GIF) and PDFs are supported.");
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setFormError("Attachment must be 5 MB or smaller.");
      return;
    }

    setUploadingAttachment(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads/attachment", {
        method: "POST",
        body: fd,
      });
      if (res.ok) {
        const data = (await res.json()) as CommentAttachment;
        setPendingAttachment(data);
        return;
      }
      if (res.status === 401) {
        // Demo/guest fallback: local browser preview URL
        const localUrl = URL.createObjectURL(file);
        setPendingAttachment({
          kind: isPdf ? "pdf" : "image",
          name: file.name,
          url: localUrl,
        });
        return;
      }
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setFormError(err.error ?? "Failed to upload attachment.");
    } catch {
      const localUrl = URL.createObjectURL(file);
      setPendingAttachment({
        kind: isPdf ? "pdf" : "image",
        name: file.name,
        url: localUrl,
      });
    } finally {
      setUploadingAttachment(false);
    }
  };

  const QUICK_EMOJIS = ["👍", "❤️", "🔥", "👀", "🎉", "✅", "🎬", "✂️"] as const;

  const toggleReaction = (commentId: string, emoji: string) => {
    setReactionsByComment((prev) => {
      const current = { ...(prev[commentId] ?? {}) };
      if (current[emoji]) {
        delete current[emoji];
      } else {
        current[emoji] = 1;
      }
      return { ...prev, [commentId]: current };
    });
  };

  const rootComments = comments
    .filter((c) => c.parentId === null)
    .filter((c) => {
      if (filter === "open") return !c.isResolved;
      if (filter === "resolved") return c.isResolved;
      return true;
    })
    .filter((c) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        c.body.toLowerCase().includes(q) ||
        c.authorName.toLowerCase().includes(q)
      );
    })
    .sort((a, b) =>
      sortOrder === "timecode"
        ? (a.timecodeMs ?? 0) - (b.timecodeMs ?? 0)
        : b.id.localeCompare(a.id)
    );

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
    if (uploadingAttachment) return;
    const isReply = replyTo !== null;
    const includeTimecode = !isReply && pinTimestamp;
    const attachmentToken = pendingAttachment
      ? `[[att:${pendingAttachment.kind}|${pendingAttachment.name.replace(/[|\]]/g, "_")}|${pendingAttachment.url}]]`
      : "";
    const composedBody = [body.trim(), attachmentToken]
      .filter(Boolean)
      .join("\n");

    const payload = {
      body: composedBody,
      parentId: replyTo ? replyTo.id : null,
      timecodeMs: includeTimecode ? Math.round(currentTimeSec * 1000) : null,
      frameNumber: includeTimecode && !isVfr ? currentFrame : null,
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
      timecodeMs: includeTimecode ? Math.round(currentTimeSec * 1000) : null,
      frameNumber: includeTimecode && !isVfr ? currentFrame : null,
      shapes: isReply ? [] : draftShapes,
    });
    setBody("");
    setPendingAttachment(null);
    setReplyTo(null);
  };

  const filterLabel =
    filter === "all"
      ? "All comments"
      : filter === "open"
        ? "Open comments"
        : "Resolved";

  return (
    <aside
      aria-label="Comments and annotations"
      className="flex h-[440px] w-full shrink-0 flex-col border-t border-border-subtle bg-sidebar lg:h-full lg:w-[384px] lg:border-l lg:border-t-0"
    >
      {/* Top Segmented Tabs: Comments | Fields */}
      <div className="shrink-0 px-3.5 pb-2 pt-3">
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
          {/* Frame-Style Sub-header: "All comments" + Filter / Sort / Search / More */}
          <div className="shrink-0 px-4 py-2">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-text-primary">
                {filterLabel}
              </span>

              <div className="flex items-center gap-1">
                {/* Filter Dropdown */}
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      aria-label="Filter comments"
                      title="Filter comments"
                      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                        filter !== "all"
                          ? "bg-accent-soft text-accent"
                          : "text-text-secondary hover:bg-surface hover:text-text-primary"
                      }`}
                    >
                      <ListFilter className="h-4 w-4" />
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align="end"
                      sideOffset={4}
                      className="animate-menu-in z-50 min-w-[144px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
                    >
                      {(
                        [
                          { id: "all", label: "All comments" },
                          { id: "open", label: "Open" },
                          { id: "resolved", label: "Resolved" },
                        ] as const
                      ).map((opt) => (
                        <DropdownMenu.Item
                          key={opt.id}
                          onSelect={() => setFilter(opt.id)}
                          className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs outline-none hover:bg-surface-hover ${
                            filter === opt.id
                              ? "font-semibold text-accent"
                              : "text-text-primary"
                          }`}
                        >
                          {opt.label}
                        </DropdownMenu.Item>
                      ))}
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>

                {/* Sort Toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setSortOrder((prev) =>
                      prev === "timecode" ? "newest" : "timecode"
                    )
                  }
                  aria-label="Toggle comment sort order"
                  title={`Sort by ${sortOrder === "timecode" ? "Newest" : "Timecode"}`}
                  className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                    sortOrder === "newest"
                      ? "bg-accent-soft text-accent"
                      : "text-text-secondary hover:bg-surface hover:text-text-primary"
                  }`}
                >
                  <ArrowDownWideNarrow className="h-4 w-4" />
                </button>

                {/* Inline Search Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen((prev) => {
                      if (prev) setSearchQuery("");
                      return !prev;
                    });
                  }}
                  aria-label="Search comments"
                  title="Search comments"
                  className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                    searchOpen
                      ? "bg-accent-soft text-accent"
                      : "text-text-secondary hover:bg-surface hover:text-text-primary"
                  }`}
                >
                  <Search className="h-4 w-4" />
                </button>

                {/* Overflow Export Menu */}
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      aria-label="Export comments"
                      title="More comment actions & export"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align="end"
                      sideOffset={4}
                      className="animate-menu-in z-50 min-w-[204px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
                    >
                      <DropdownMenu.Item
                        onSelect={() => {
                          const csv = exportCommentsToCsv(
                            comments,
                            fps,
                            dropFrame
                          );
                          downloadTextFile(
                            `${assetTitle.replace(/\.[^.]+$/, "")}-comments.csv`,
                            csv,
                            "text/csv;charset=utf-8"
                          );
                        }}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                      >
                        <Download className="h-3.5 w-3.5 text-text-secondary" />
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
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                      >
                        <Download className="h-3.5 w-3.5 text-text-secondary" />
                        Export EDL (DaVinci Resolve)
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              </div>
            </div>

            {searchOpen ? (
              <div className="animate-menu-in mt-2 flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-text-muted" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search comments..."
                  aria-label="Filter comments by keyword"
                  className="w-full bg-transparent text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear comment search"
                    className="text-text-muted hover:text-text-primary"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Comment Thread List (Exact Frame.io Card Flow) */}
          <div className="flex-1 space-y-2.5 overflow-y-auto px-3.5 pb-3 pt-1">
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
                    : null;

                return (
                  <div
                    key={comment.id}
                    onClick={() => onSelectComment(comment)}
                    className={`animate-card-in group/card min-w-0 cursor-pointer overflow-hidden rounded-xl border p-3.5 transition-all duration-150 ${
                      isActive
                        ? "border-border-strong bg-surface-hover shadow-sm"
                        : "border-transparent bg-surface/65 hover:border-border-subtle hover:bg-surface"
                    } ${comment.isResolved ? "opacity-60" : ""}`}
                  >
                    {/* Header: Avatar + Author + Time | #N + Globe */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cta text-[11px] font-bold text-cta-ink">
                          {comment.authorInitials}
                        </span>
                        <div className="flex min-w-0 items-baseline gap-1.5">
                          <span className="truncate text-[13.5px] font-semibold text-text-primary">
                            {comment.authorName}
                          </span>
                          <span className="shrink-0 text-xs text-text-muted">
                            {comment.createdAt}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 text-text-muted">
                        <span className="text-xs tabular-nums">#{idx + 1}</span>
                        <Globe className="h-3.5 w-3.5 opacity-80" />
                      </div>
                    </div>

                    {/* Inline Timecode Pill + Flowing Comment Body + Real Attachments */}
                    <div className="mt-2 min-w-0 overflow-hidden pl-9">
                      {(() => {
                        const { text, attachments } = parseCommentBody(
                          comment.body
                        );
                        return (
                          <>
                            <p className="break-words whitespace-pre-wrap text-[13.5px] leading-relaxed text-text-primary">
                              {tcLabel ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectComment(comment);
                                  }}
                                  className="mr-1.5 inline-block rounded bg-accent-soft px-1.5 py-0.5 align-baseline text-xs font-semibold tabular-nums text-accent transition-opacity hover:opacity-85"
                                >
                                  {tcLabel}
                                </button>
                              ) : null}
                              {comment.annotationJson ? (
                                <span
                                  title="Includes frame annotation"
                                  className="mr-1.5 inline-flex items-center gap-0.5 align-baseline text-xs text-accent"
                                >
                                  <PenTool className="h-3 w-3" />
                                  {comment.annotationJson.shapes.length}
                                </span>
                              ) : null}
                              {text}
                            </p>

                            {attachments.length > 0 ? (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="mt-2 w-full min-w-0 max-w-full space-y-2"
                              >
                                {attachments.map((att, attIdx) =>
                                  att.kind === "image" ? (
                                    <button
                                      key={`${att.url}-${attIdx}`}
                                      type="button"
                                      onClick={() =>
                                        setLightboxImage({
                                          url: att.url,
                                          name: att.name,
                                        })
                                      }
                                      className="group/img block w-full max-w-full overflow-hidden rounded-lg border border-border-subtle bg-canvas text-left transition-colors hover:border-border-strong"
                                    >
                                      <img
                                        src={att.url}
                                        alt={att.name}
                                        className="block max-h-40 w-full object-cover transition-transform duration-200 group-hover/img:scale-[1.02]"
                                      />
                                      <div className="flex w-full min-w-0 items-center justify-between gap-2 px-2 py-1 text-[11px] text-text-secondary">
                                        <span className="min-w-0 flex-1 truncate">
                                          {att.name}
                                        </span>
                                        <ExternalLink className="h-3 w-3 shrink-0 text-text-muted" />
                                      </div>
                                    </button>
                                  ) : (
                                    <button
                                      key={`${att.url}-${attIdx}`}
                                      type="button"
                                      onClick={() =>
                                        window.open(
                                          att.url,
                                          "_blank",
                                          "noopener,noreferrer"
                                        )
                                      }
                                      className="flex w-full min-w-0 max-w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-border-subtle bg-canvas px-2.5 py-2 text-left text-xs text-text-primary transition-colors hover:border-border-strong hover:bg-surface-hover"
                                    >
                                      <span className="flex min-w-0 flex-1 items-center gap-2">
                                        <FileText className="h-4 w-4 shrink-0 text-accent" />
                                        <span className="min-w-0 flex-1 truncate font-medium">
                                          {att.name}
                                        </span>
                                      </span>
                                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                                    </button>
                                  )
                                )}
                              </div>
                            ) : null}
                          </>
                        );
                      })()}

                      {/* Reactions Row */}
                      {Object.keys(reactionsByComment[comment.id] ?? {}).length >
                      0 ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2 flex flex-wrap items-center gap-1"
                        >
                          {Object.entries(
                            reactionsByComment[comment.id] ?? {}
                          ).map(([emoji, count]) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => toggleReaction(comment.id, emoji)}
                              className="inline-flex items-center gap-1 rounded-full border border-border-strong bg-canvas px-2 py-0.5 text-xs text-text-primary transition-colors hover:border-accent"
                            >
                              <span>{emoji}</span>
                              <span className="text-[11px] tabular-nums text-text-secondary">
                                {count}
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {/* Footer: Reply | Read by You + Emoji + More + Resolve (Frame.io 1:1) */}
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setReplyTo(comment);
                            onClearDraftShapes();
                          }}
                          className="text-xs font-medium text-text-secondary transition-colors hover:text-text-primary"
                        >
                          Reply
                        </button>

                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`flex items-center gap-1.5 transition-opacity duration-150 ${
                            isActive || comment.isResolved
                              ? "opacity-100"
                              : "opacity-0 group-hover/card:opacity-100"
                          }`}
                        >
                          <span className="mr-1 text-[11px] text-text-muted">
                            Read by You
                          </span>

                          {/* Emoji Reaction Picker */}
                          <DropdownMenu.Root>
                            <DropdownMenu.Trigger asChild>
                              <button
                                type="button"
                                title="Add reaction"
                                aria-label="Add reaction"
                                className="flex h-6 w-6 items-center justify-center rounded-full border border-border-strong text-text-secondary transition-colors hover:bg-canvas hover:text-text-primary"
                              >
                                <Smile className="h-3.5 w-3.5" />
                              </button>
                            </DropdownMenu.Trigger>
                            <DropdownMenu.Portal>
                              <DropdownMenu.Content
                                align="end"
                                sideOffset={4}
                                className="animate-menu-in z-50 flex items-center gap-1 rounded-full border border-border-strong bg-surface p-1 shadow-2xl"
                              >
                                {QUICK_EMOJIS.slice(0, 5).map((emoji) => (
                                  <DropdownMenu.Item
                                    key={emoji}
                                    onSelect={() =>
                                      toggleReaction(comment.id, emoji)
                                    }
                                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-sm outline-none transition-transform hover:scale-125 hover:bg-surface-hover"
                                  >
                                    {emoji}
                                  </DropdownMenu.Item>
                                ))}
                              </DropdownMenu.Content>
                            </DropdownMenu.Portal>
                          </DropdownMenu.Root>

                          {/* Comment Overflow Menu */}
                          <DropdownMenu.Root>
                            <DropdownMenu.Trigger asChild>
                              <button
                                type="button"
                                title="Comment actions"
                                aria-label="More comment actions"
                                className="flex h-6 w-6 items-center justify-center rounded-full border border-border-strong text-text-secondary transition-colors hover:bg-canvas hover:text-text-primary"
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" />
                              </button>
                            </DropdownMenu.Trigger>
                            <DropdownMenu.Portal>
                              <DropdownMenu.Content
                                align="end"
                                sideOffset={4}
                                className="animate-menu-in z-50 min-w-[148px] rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
                              >
                                <DropdownMenu.Item
                                  onSelect={() =>
                                    void navigator.clipboard?.writeText(
                                      comment.body
                                    )
                                  }
                                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                                >
                                  <Copy className="h-3.5 w-3.5 text-text-secondary" />
                                  Copy comment
                                </DropdownMenu.Item>
                                <DropdownMenu.Item
                                  onSelect={() => onSelectComment(comment)}
                                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-text-primary outline-none hover:bg-surface-hover"
                                >
                                  <Timer className="h-3.5 w-3.5 text-text-secondary" />
                                  Jump to frame
                                </DropdownMenu.Item>
                              </DropdownMenu.Content>
                            </DropdownMenu.Portal>
                          </DropdownMenu.Root>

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
                              className="flex h-6 w-6 items-center justify-center rounded-full border border-border-strong text-text-secondary transition-colors hover:bg-canvas hover:text-text-primary"
                            >
                              {comment.isResolved ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
                              ) : (
                                <Circle className="h-3.5 w-3.5" />
                              )}
                            </button>
                          ) : null}
                        </div>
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

          {/* Frame.io 1:1 Compact Bottom Composer */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 border-t border-border-subtle bg-sidebar p-3"
          >
            <div className="rounded-xl border border-border-subtle bg-surface p-3 transition-colors focus-within:border-border-strong">
              {replyTo ? (
                <div className="mb-2 flex items-center justify-between rounded-md bg-canvas px-2.5 py-1 text-xs text-text-secondary">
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
              ) : null}

              {/* Inline Timecode Pill + Comment Input on Same Line */}
              <div className="flex items-start gap-2">
                {!replyTo && pinTimestamp ? (
                  <span className="mt-0.5 shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-xs font-semibold tabular-nums text-accent">
                    {currentTcLabel}
                  </span>
                ) : null}

                <textarea
                  rows={2}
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
                  className="min-h-[44px] w-full resize-none bg-transparent text-[13.5px] leading-snug text-text-primary placeholder:text-text-muted focus:outline-none"
                />
              </div>

              {/* Pending Photo / PDF Attachment Preview Chip */}
              {uploadingAttachment ? (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-border-subtle bg-canvas px-2.5 py-1.5 text-xs text-text-secondary">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                  <span>Uploading attachment…</span>
                </div>
              ) : pendingAttachment ? (
                <div className="animate-menu-in mt-2 flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-canvas p-1.5 pr-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {pendingAttachment.kind === "image" ? (
                      <img
                        src={pendingAttachment.url}
                        alt={pendingAttachment.name}
                        className="h-9 w-9 shrink-0 rounded object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-surface text-accent">
                        <FileText className="h-4 w-4" />
                      </span>
                    )}
                    <span className="truncate text-xs font-medium text-text-primary">
                      {pendingAttachment.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingAttachment(null)}
                    aria-label="Remove attachment"
                    className="rounded p-1 text-text-muted hover:bg-surface hover:text-text-primary"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}

              {formError ? (
                <p role="alert" className="mt-1.5 text-xs text-danger-fg">
                  {formError}
                </p>
              ) : null}

              {/* Hidden file picker for photo (max 5MB) or PDF attachment */}
              <input
                ref={attachInputRef}
                type="file"
                accept="image/*,application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void handleAttachmentFileChange(file);
                }}
              />

              {/* Bottom Action Bar: 4 Frame-style icons | Right Public pill + Send button */}
              <div className="mt-2.5 flex items-center justify-between pt-1">
                <div className="flex items-center gap-1">
                  {!replyTo ? (
                    <button
                      type="button"
                      onClick={() => setPinTimestamp((prev) => !prev)}
                      title={
                        pinTimestamp
                          ? "Timecode pinned (click for general comment)"
                          : "Pin comment to current timecode"
                      }
                      aria-label="Toggle timestamp pin"
                      aria-pressed={pinTimestamp}
                      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                        pinTimestamp
                          ? "bg-accent-soft text-accent"
                          : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                      }`}
                    >
                      <Timer className="h-4 w-4" />
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => attachInputRef.current?.click()}
                    title="Attach reference file"
                    aria-label="Attach reference file"
                    className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>

                  <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                      <button
                        type="button"
                        title="Insert emoji"
                        aria-label="Insert emoji"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
                      >
                        <Smile className="h-4 w-4" />
                      </button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                      <DropdownMenu.Content
                        align="start"
                        side="top"
                        sideOffset={6}
                        className="animate-menu-in z-50 flex items-center gap-1 rounded-full border border-border-strong bg-surface p-1 shadow-2xl"
                      >
                        {QUICK_EMOJIS.map((emoji) => (
                          <DropdownMenu.Item
                            key={emoji}
                            onSelect={() => setBody((prev) => `${prev}${emoji}`)}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-sm outline-none transition-transform hover:scale-125 hover:bg-surface-hover"
                          >
                            {emoji}
                          </DropdownMenu.Item>
                        ))}
                      </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                  </DropdownMenu.Root>

                  {onToggleAnnotate && !replyTo ? (
                    <button
                      type="button"
                      onClick={onToggleAnnotate}
                      title="Draw frame annotation"
                      aria-label="Toggle annotation tools"
                      aria-pressed={isAnnotating}
                      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                        isAnnotating || draftShapes.length > 0
                          ? "bg-accent-soft text-accent"
                          : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                      }`}
                    >
                      <PenTool className="h-4 w-4" />
                    </button>
                  ) : null}

                  {draftShapes.length > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded bg-canvas px-1.5 py-0.5 text-[11px] text-text-secondary">
                      {draftShapes.length}
                      <button
                        type="button"
                        onClick={onClearDraftShapes}
                        className="text-text-muted hover:text-text-primary"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-canvas px-2.5 py-1 text-xs font-medium text-text-secondary">
                    <Globe className="h-3.5 w-3.5" />
                    {guestMode ? guestName ?? "Guest" : "Public"}
                  </span>

                  <button
                    type="submit"
                    aria-label="Post comment"
                    title="Post comment (Ctrl+Enter)"
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-cta text-cta-ink transition-colors hover:bg-cta-hover"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </form>
        </>
      )}

      {/* Full-Size Photo Attachment Lightbox */}
      <Dialog.Root
        open={lightboxImage !== null}
        onOpenChange={(open) => {
          if (!open) setLightboxImage(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="animate-overlay-in fixed inset-0 z-50 bg-canvas/85 backdrop-blur-xs" />
          <Dialog.Content className="animate-dialog-in fixed left-1/2 top-1/2 z-50 max-h-[90vh] max-w-[90vw] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl border border-border-strong bg-sidebar p-3 shadow-2xl focus:outline-none">
            <div className="mb-2 flex items-center justify-between gap-4">
              <Dialog.Title className="truncate text-xs font-semibold text-text-primary">
                {lightboxImage?.name ?? "Attachment"}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close image preview"
                  className="rounded-md p-1 text-text-secondary hover:bg-surface hover:text-text-primary"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
            {lightboxImage ? (
              <img
                src={lightboxImage.url}
                alt={lightboxImage.name}
                className="max-h-[80vh] max-w-[84vw] rounded-lg object-contain"
              />
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </aside>
  );
}
