"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Copy, Link2, Lock, X } from "lucide-react";

interface ShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
}

export function ShareModal({
  open,
  onOpenChange,
  projectName,
}: ShareModalProps) {
  const [requirePassword, setRequirePassword] = useState(true);
  const [password, setPassword] = useState("mythos2026");
  const [allowComments, setAllowComments] = useState(true);
  const [allowDownloads, setAllowDownloads] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/s/demo-mythos-review`
      : "/s/demo-mythos-review";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-canvas/80 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-strong bg-sidebar p-5 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-sm font-semibold text-text-primary">
                Share Review Link
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-text-secondary">
                {projectName} — Guests can comment and draw annotations.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close share dialog"
                className="rounded-md p-1 text-text-secondary hover:bg-surface hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="mt-4 space-y-3.5">
            {/* Link Preview */}
            <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface p-2">
              <Link2 className="h-4 w-4 shrink-0 text-accent" />
              <code className="flex-1 truncate font-mono text-[11px] text-text-primary">
                {shareUrl}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md bg-cta px-2.5 py-1 text-[11px] font-semibold text-cta-ink hover:bg-cta-hover"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
            </div>

            {/* Password Option */}
            <div className="space-y-2 rounded-lg border border-border-subtle bg-surface/60 p-3">
              <label className="flex cursor-pointer items-center justify-between text-xs text-text-primary">
                <span className="flex items-center gap-2 font-medium">
                  <Lock className="h-3.5 w-3.5 text-text-secondary" />
                  Require Password
                </span>
                <input
                  type="checkbox"
                  checked={requirePassword}
                  onChange={(e) => setRequirePassword(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
              </label>
              {requirePassword ? (
                <input
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-label="Share link password"
                  className="h-8 w-full rounded-md border border-border-subtle bg-canvas px-2.5 font-mono text-xs text-text-primary focus:border-accent focus:outline-none"
                />
              ) : null}
            </div>

            {/* Permissions */}
            <div className="space-y-2 rounded-lg border border-border-subtle bg-surface/60 p-3 text-xs">
              <label className="flex cursor-pointer items-center justify-between text-text-primary">
                <span>Allow Guest Comments & Annotations</span>
                <input
                  type="checkbox"
                  checked={allowComments}
                  onChange={(e) => setAllowComments(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between text-text-primary">
                <span>Allow Proxy Download</span>
                <input
                  type="checkbox"
                  checked={allowDownloads}
                  onChange={(e) => setAllowDownloads(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
              </label>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2">
            <Dialog.Close asChild>
              <button
                type="button"
                className="rounded-md border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-surface-hover hover:text-text-primary"
              >
                Done
              </button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
