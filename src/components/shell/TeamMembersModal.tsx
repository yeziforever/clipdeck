"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Copy, Link2, Loader2, Trash2, UserPlus, Users, X } from "lucide-react";

export interface WorkspaceMemberInfo {
  userId: string;
  name: string;
  email: string;
  role: "owner" | "member";
}

interface TeamMembersModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceName: string;
  members: WorkspaceMemberInfo[];
  myRole: "owner" | "member";
  invitePath?: string | null;
  onAddMember: (email: string) => Promise<string | null>;
  onRemoveMember: (userId: string) => Promise<void>;
}

export function TeamMembersModal({
  open,
  onOpenChange,
  workspaceName,
  members,
  myRole,
  invitePath = null,
  onAddMember,
  onRemoveMember,
}: TeamMembersModalProps) {
  const [email, setEmail] = useState("");
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const errMsg = await onAddMember(trimmed);
      if (errMsg) {
        setError(errMsg);
      } else {
        setSuccess(`Added ${trimmed} to ${workspaceName}.`);
        setEmail("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="animate-overlay-in fixed inset-0 z-50 bg-black/70 backdrop-blur-xs" />
        <Dialog.Content className="animate-dialog-in fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-strong bg-sidebar p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent">
                <Users className="h-4.5 w-4.5" />
              </div>
              <div>
                <Dialog.Title className="text-sm font-semibold text-text-primary">
                  Workspace Team
                </Dialog.Title>
                <Dialog.Description className="text-xs text-text-secondary">
                  Editors in {workspaceName} share access to all projects.
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close team modal"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-text-muted transition-colors hover:bg-surface hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {myRole === "owner" && invitePath ? (
            <div className="mt-4 rounded-lg border border-border-subtle bg-surface p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                  <Link2 className="h-3.5 w-3.5 text-accent" />
                  Editor Invite Link
                </span>
                <span className="text-[10px] text-text-muted">Valid 7 days</span>
              </div>
              <p className="mt-1 text-[11px] text-text-secondary">
                Send this link to any editor — opening it adds them directly to{" "}
                {workspaceName}.
              </p>
              <button
                type="button"
                onClick={async () => {
                  const fullUrl =
                    typeof window !== "undefined"
                      ? `${window.location.origin}${invitePath}`
                      : invitePath;
                  await navigator.clipboard?.writeText(fullUrl).catch(() => {});
                  setCopiedInvite(true);
                  window.setTimeout(() => setCopiedInvite(false), 2200);
                }}
                className="mt-2.5 flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md bg-cta px-3 text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
              >
                {copiedInvite ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Invite Link Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Editor Invite Link
                  </>
                )}
              </button>
            </div>
          ) : null}

          {myRole === "owner" ? (
            <form onSubmit={handleSubmit} className="mt-4 space-y-2">
              <label className="block text-[11px] font-medium text-text-secondary">
                Add editor by ClipDeck account email
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="editor@agency.com"
                  className="h-9 min-w-0 flex-1 rounded-md border border-border-subtle bg-canvas px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-cta px-3.5 text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" />
                  )}
                  Add
                </button>
              </div>
              {error ? (
                <p
                  role="alert"
                  className="rounded-md bg-danger-bg px-2.5 py-1.5 text-[11px] text-danger-fg"
                >
                  {error}
                </p>
              ) : null}
              {success ? (
                <p className="rounded-md bg-status-approved-bg px-2.5 py-1.5 text-[11px] text-status-approved-fg">
                  {success}
                </p>
              ) : null}
            </form>
          ) : null}

          <div className="mt-5">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Members ({members.length})
            </p>
            <div className="max-h-60 space-y-1.5 overflow-y-auto">
              {members.map((m) => {
                const initials = m.name
                  .split(/\s+/)
                  .map((p) => p[0] ?? "")
                  .join("")
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <div
                    key={m.userId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-cta text-[11px] font-bold text-cta-ink">
                        {initials || "ED"}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-text-primary">
                          {m.name}
                        </p>
                        <p className="truncate text-[11px] text-text-secondary">
                          {m.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] font-medium capitalize text-text-secondary">
                        {m.role === "owner" ? "Owner" : "Editor"}
                      </span>
                      {myRole === "owner" && m.role !== "owner" ? (
                        <button
                          type="button"
                          disabled={removingId === m.userId}
                          onClick={async () => {
                            setRemovingId(m.userId);
                            try {
                              await onRemoveMember(m.userId);
                            } finally {
                              setRemovingId(null);
                            }
                          }}
                          title="Remove editor"
                          aria-label={`Remove ${m.name}`}
                          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-text-muted transition-colors hover:bg-danger-bg hover:text-danger-fg disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
