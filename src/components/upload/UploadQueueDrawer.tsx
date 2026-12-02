"use client";

import { AlertCircle, CheckCircle2, CloudUpload, Loader2, X } from "lucide-react";

export interface UploadQueueItem {
  id: string;
  filename: string;
  sizeBytes: number;
  status: "probing" | "uploading" | "done" | "error";
  progressPct: number;
  speedMbps?: number;
  etaLabel?: string;
  error?: string;
}

interface UploadQueueDrawerProps {
  items: UploadQueueItem[];
  onDismiss: (id: string) => void;
  onClearDone: () => void;
}

export function UploadQueueDrawer({
  items,
  onDismiss,
  onClearDone,
}: UploadQueueDrawerProps) {
  if (items.length === 0) return null;

  const activeCount = items.filter(
    (i) => i.status === "probing" || i.status === "uploading"
  ).length;
  const hasDone = items.some((i) => i.status === "done");

  return (
    <aside
      aria-label="Upload queue"
      className="animate-drawer-in fixed bottom-4 right-4 z-50 w-[340px] max-w-[92vw] overflow-hidden rounded-xl border border-border-strong bg-sidebar shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-border-subtle px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
          <CloudUpload className="h-4 w-4 text-accent" />
          <span>
            {activeCount > 0
              ? `Uploading ${activeCount} ${activeCount === 1 ? "clip" : "clips"}...`
              : "Uploads"}
          </span>
        </div>
        {hasDone ? (
          <button
            type="button"
            onClick={onClearDone}
            className="text-[11px] text-text-secondary hover:text-text-primary"
          >
            Clear completed
          </button>
        ) : null}
      </div>

      <div className="max-h-60 divide-y divide-border-subtle overflow-y-auto">
        {items.map((item) => (
          <div key={item.id} className="space-y-1.5 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {item.status === "done" ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                ) : item.status === "error" ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-danger-fg" />
                ) : (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-accent" />
                )}
                <span className="truncate text-xs font-medium text-text-primary">
                  {item.filename}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                aria-label={`Dismiss ${item.filename}`}
                className="rounded p-0.5 text-text-muted hover:bg-surface hover:text-text-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {item.status === "uploading" || item.status === "probing" ? (
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface">
                  <div
                    className="h-full bg-accent transition-all"
                    style={{ width: `${item.progressPct}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] text-text-secondary">
                  {item.progressPct}%
                </span>
              </div>
            ) : null}

            {item.error ? (
              <p className="text-[11px] leading-snug text-danger-fg">
                {item.error}
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </aside>
  );
}
