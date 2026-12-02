"use client";

import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpCircle, FolderPlus, X } from "lucide-react";

export interface ContextMenuPosition {
  x: number;
  y: number;
}

interface CanvasContextMenuProps {
  position: ContextMenuPosition | null;
  onClose: () => void;
  onUploadAsset: () => void;
  onUploadFolder: () => void;
  onNewFolder: () => void;
}

export function CanvasContextMenu({
  position,
  onClose,
  onUploadAsset,
  onUploadFolder,
  onNewFolder,
}: CanvasContextMenuProps) {
  useEffect(() => {
    if (!position) return;

    const handleClose = () => onClose();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    window.addEventListener("click", handleClose);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("click", handleClose);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [position, onClose]);

  if (!position) return null;

  const menuWidth = 196;
  const menuHeight = 148;
  const clampedX =
    typeof window !== "undefined"
      ? Math.min(position.x, Math.max(8, window.innerWidth - menuWidth - 8))
      : position.x;
  const clampedY =
    typeof window !== "undefined"
      ? Math.min(position.y, Math.max(8, window.innerHeight - menuHeight - 8))
      : position.y;

  return (
    <div
      role="menu"
      aria-label="Project canvas actions"
      onClick={(e) => e.stopPropagation()}
      style={{ left: `${clampedX}px`, top: `${clampedY}px` }}
      className="animate-menu-in fixed z-50 w-[196px] overflow-hidden rounded-xl border border-border-strong bg-surface p-1.5 shadow-2xl"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onUploadAsset();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-text-primary transition-colors hover:bg-surface-hover"
      >
        <ArrowUpCircle className="h-4 w-4 text-text-secondary" />
        Upload Clip
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onUploadFolder();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-text-primary transition-colors hover:bg-surface-hover"
      >
        <ArrowUpCircle className="h-4 w-4 text-text-secondary" />
        Upload Folder
      </button>

      <div className="my-1.5 h-px bg-border-subtle" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onNewFolder();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-text-primary transition-colors hover:bg-surface-hover"
      >
        <FolderPlus className="h-4 w-4 text-text-secondary" />
        New Folder
      </button>
    </div>
  );
}

interface NewFolderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateFolder: (name: string) => Promise<void> | void;
}

export function NewFolderDialog({
  open,
  onOpenChange,
  onCreateFolder,
}: NewFolderDialogProps) {
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Folder name is required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreateFolder(trimmed);
      setName("");
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create folder.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setName("");
          setError(null);
        }
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-canvas/80 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-strong bg-sidebar p-5 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-sm font-semibold text-text-primary">
                New Folder
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-text-secondary">
                Organize clips inside this project deck.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close new folder dialog"
                className="rounded-md p-1 text-text-secondary hover:bg-surface hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Client Finals"
              aria-label="Folder name"
              className="h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />

            {error ? (
              <p role="alert" className="text-xs text-danger-fg">
                {error}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-1">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-md border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-cta px-3.5 py-1.5 text-xs font-semibold text-cta-ink hover:bg-cta-hover disabled:opacity-50"
              >
                {submitting ? "Creating..." : "Create Folder"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
