"use client";

import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertCircle, CheckCircle2, CloudUpload, Loader2, X } from "lucide-react";
import { probeMp4HeaderBytes } from "@/lib/media/mp4-probe";
import { uploadMissingParts } from "@/lib/upload/multipart-client";

interface UploadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string | null;
  projectId: string;
  folderId: string | null;
  folderMode?: boolean;
  initialFile?: File | null;
  onUploaded: () => void;
}

function readVideoMetadata(file: File): Promise<{
  durationMs: number;
  width: number;
  height: number;
}> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const result = {
        durationMs: Math.max(0, Math.round((video.duration || 0) * 1000)),
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
      };
      URL.revokeObjectURL(url);
      resolve(result);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ durationMs: 0, width: 0, height: 0 });
    };
    video.src = url;
  });
}

export function UploadModal({
  open,
  onOpenChange,
  workspaceId,
  projectId,
  folderId,
  folderMode = false,
  initialFile = null,
  onUploaded,
}: UploadModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [status, setStatus] = useState<"idle" | "probing" | "uploading" | "done" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open && initialFile) {
      void handleFileChange(initialFile);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFile]);

  const reset = () => {
    setSelectedFile(null);
    setProgressPct(0);
    setStatus("idle");
    setErrorMsg(null);
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    setErrorMsg(null);
    setProgressPct(0);
    setStatus("probing");

    try {
      const headerBuf = await file.slice(0, 65_536).arrayBuffer();
      const probe = probeMp4HeaderBytes(new Uint8Array(headerBuf));
      if (!probe.isWebSafe) {
        setStatus("error");
        setErrorMsg(
          probe.reason ??
            "Non-web codec or missing faststart. Run: npx tsx scripts/review-ingest.ts <file> --upload"
        );
        return;
      }
      setStatus("idle");
    } catch {
      setStatus("error");
      setErrorMsg("Could not inspect file header.");
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    if (!workspaceId) {
      setStatus("error");
      setErrorMsg("Sign in at /login to upload real files to PostgreSQL & Local Storage.");
      return;
    }

    setStatus("uploading");
    setErrorMsg(null);
    setProgressPct(5);

    try {
      const initRes = await fetch("/api/uploads/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          projectId,
          folderId,
          title: selectedFile.name,
          contentType: selectedFile.type || "video/mp4",
          declaredSizeBytes: selectedFile.size,
        }),
      });
      if (!initRes.ok) {
        const err = (await initRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? `Upload init failed (${initRes.status})`);
      }

      const initData = (await initRes.json()) as {
        versionId: string;
        uploadId: string;
        storageKey: string;
        partSize: number;
      };

      const completedParts = await uploadMissingParts({
        fileSize: selectedFile.size,
        readSlice: (start, end) => selectedFile.slice(start, end),
        state: {
          versionId: initData.versionId,
          uploadId: initData.uploadId,
          storageKey: initData.storageKey,
          partSize: initData.partSize,
          completedParts: [],
        },
        transport: {
          signParts: async (versionId, partNumbers) => {
            const res = await fetch(`/api/uploads/${versionId}/parts`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ workspaceId, partNumbers }),
            });
            if (!res.ok) throw new Error(`Part signing failed (${res.status})`);
            const data = (await res.json()) as { urls: Record<number, string> };
            return data.urls;
          },
          uploadPart: async (url, chunk) => {
            const res = await fetch(url, {
              method: "PUT",
              body: chunk as Blob,
            });
            if (!res.ok) throw new Error(`Chunk upload failed (${res.status})`);
            const etag = res.headers.get("etag") ?? res.headers.get("ETag");
            if (!etag) throw new Error("Missing ETag header from storage");
            return etag;
          },
        },
        onPartComplete: (_part, total) => {
          setProgressPct((prev) =>
            Math.min(92, Math.max(prev + Math.round(80 / total), 20))
          );
        },
      });

      const meta = await readVideoMetadata(selectedFile);
      const completeRes = await fetch(
        `/api/uploads/${initData.versionId}/complete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId,
            parts: completedParts,
            durationMs: meta.durationMs,
            fpsNum: 30,
            fpsDen: 1,
            isVfr: false,
            dropFrame: false,
            width: meta.width,
            height: meta.height,
          }),
        }
      );

      if (!completeRes.ok) {
        const err = (await completeRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? `Upload completion failed (${completeRes.status})`);
      }

      setProgressPct(100);
      setStatus("done");
      onUploaded();
      window.setTimeout(() => {
        reset();
        onOpenChange(false);
      }, 600);
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && status !== "uploading") reset();
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-canvas/80 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border-strong bg-sidebar p-5 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-sm font-semibold text-text-primary">
                {folderMode ? "Upload Folder" : "Upload Clip"}
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-text-secondary">
                {folderMode
                  ? "Select a folder containing faststart H.264 .mp4 clips."
                  : "Faststart H.264 .mp4 uploads directly via 16 MiB multipart chunks."}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close upload dialog"
                className="rounded-md p-1 text-text-secondary hover:bg-surface hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="mt-4 space-y-3.5">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border-strong bg-surface/60 px-4 py-8 text-center transition-colors hover:border-accent hover:bg-surface">
              <CloudUpload className="mb-2 h-6 w-6 text-accent" />
              <span className="text-xs font-medium text-text-primary">
                {selectedFile ? selectedFile.name : "Choose an .mp4 file"}
              </span>
              <span className="mt-1 text-[11px] text-text-muted">
                {selectedFile
                  ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB`
                  : "ProRes / HEVC / VFR? Use: npx tsx scripts/review-ingest.ts"}
              </span>
              <input
                type="file"
                accept="video/mp4,.mp4"
                multiple={folderMode}
                {...(folderMode
                  ? ({ webkitdirectory: "", directory: "" } as Record<
                      string,
                      string
                    >)
                  : {})}
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  const firstMp4 =
                    files.find((f) => f.name.toLowerCase().endsWith(".mp4")) ??
                    files[0] ??
                    null;
                  void handleFileChange(firstMp4);
                }}
                className="sr-only"
              />
            </label>

            {status === "uploading" || status === "done" ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-text-secondary">
                  <span className="flex items-center gap-1.5">
                    {status === "done" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
                    ) : (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                    )}
                    {status === "done" ? "Upload verified & ready" : "Uploading chunks..."}
                  </span>
                  <span className="font-mono">{progressPct}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                  <div
                    className="h-full bg-accent transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            ) : null}

            {errorMsg ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md bg-danger-bg px-3 py-2 text-xs text-danger-fg"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            ) : null}
          </div>

          <div className="mt-5 flex items-center justify-end gap-2">
            <Dialog.Close asChild>
              <button
                type="button"
                disabled={status === "uploading"}
                className="rounded-md border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
              >
                Cancel
              </button>
            </Dialog.Close>
            <button
              type="button"
              disabled={!selectedFile || status === "uploading" || status === "error" || status === "probing"}
              onClick={() => void handleUpload()}
              className="rounded-md bg-cta px-3.5 py-1.5 text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover disabled:opacity-50"
            >
              {status === "uploading" ? "Uploading..." : "Start Upload"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
