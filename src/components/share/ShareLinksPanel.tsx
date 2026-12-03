"use client";

import {
  Ban,
  Calendar,
  Download,
  ExternalLink,
  Link2,
  Lock,
  MessageSquare,
  Plus,
} from "lucide-react";

export interface ShareLinkSummary {
  id: string;
  label: string;
  scopeType: "project" | "folder" | "assets";
  hasPassword: boolean;
  allowComments: boolean;
  allowDownloads: boolean;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  shareUrl?: string;
}

interface ShareLinksPanelProps {
  links: ShareLinkSummary[];
  onCreateNew: () => void;
  onRevoke: (linkId: string) => void;
}

export function ShareLinksPanel({
  links,
  onCreateNew,
  onRevoke,
}: ShareLinksPanelProps) {
  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold text-text-primary">
            Share Links
          </h1>
          <p className="mt-0.5 text-xs text-text-secondary">
            Manage client review links, passwords, expirations, and instant
            revocation.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-cta px-3.5 text-[13px] font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
        >
          <Plus className="h-4 w-4" />
          New Share Link
        </button>
      </div>

      {links.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface/50 px-6 py-16 text-center">
          <Link2 className="mb-3 h-7 w-7 text-text-muted" />
          <p className="text-sm font-semibold text-text-primary">
            No share links yet
          </p>
          <p className="mt-1 max-w-sm text-xs text-text-secondary">
            Create a password-protected review link to collect frame-accurate
            feedback from clients without requiring an account.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {links.map((link) => {
            const isRevoked = link.revokedAt !== null;
            const isExpired =
              link.expiresAt !== null &&
              new Date(link.expiresAt).getTime() <= Date.now();
            const isActive = !isRevoked && !isExpired;

            return (
              <div
                key={link.id}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-surface px-4 py-3.5 transition-colors ${
                  isActive
                    ? "border-border-subtle"
                    : "border-border-subtle opacity-65"
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link2 className="h-4 w-4 shrink-0 text-accent" />
                    <span className="truncate text-[13px] font-semibold text-text-primary">
                      {link.label}
                    </span>
                    <span className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[10px] uppercase text-text-secondary">
                      {link.scopeType}
                    </span>
                    {isRevoked ? (
                      <span className="rounded bg-danger-bg px-2 py-0.5 text-[11px] font-medium text-danger-fg">
                        Revoked
                      </span>
                    ) : isExpired ? (
                      <span className="rounded bg-danger-bg px-2 py-0.5 text-[11px] font-medium text-danger-fg">
                        Expired
                      </span>
                    ) : (
                      <span className="status-approved rounded px-2 py-0.5 text-[11px] font-medium">
                        Active
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-text-secondary">
                    {link.hasPassword ? (
                      <span className="inline-flex items-center gap-1">
                        <Lock className="h-3 w-3" />
                        Password protected
                      </span>
                    ) : null}
                    {link.allowComments ? (
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" />
                        Comments on
                      </span>
                    ) : null}
                    {link.allowDownloads ? (
                      <span className="inline-flex items-center gap-1">
                        <Download className="h-3 w-3" />
                        Downloads on
                      </span>
                    ) : null}
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {link.expiresAt
                        ? `Expires ${new Date(link.expiresAt).toLocaleDateString()}`
                        : "No expiry"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {link.shareUrl && isActive ? (
                    <button
                      type="button"
                      onClick={() =>
                        window.open(
                          link.shareUrl!,
                          "_blank",
                          "noopener,noreferrer"
                        )
                      }
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border-strong bg-sidebar px-2.5 text-xs font-medium text-text-primary hover:bg-surface-hover"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open
                    </button>
                  ) : null}

                  {isActive ? (
                    <button
                      type="button"
                      onClick={() => onRevoke(link.id)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-subtle bg-danger-bg px-2.5 text-xs font-medium text-danger-fg hover:opacity-90"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Revoke
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
