import { PART_SIZE_BYTES } from "@/lib/schemas/upload";

export interface CompletedUploadPart {
  partNumber: number;
  etag: string;
}

export interface ResumableUploadState {
  versionId: string;
  uploadId: string;
  storageKey: string;
  partSize: number;
  completedParts: CompletedUploadPart[];
}

export interface MultipartUploadTransport {
  signParts(
    versionId: string,
    partNumbers: number[]
  ): Promise<Record<number, string>>;
  uploadPart(url: string, chunk: Blob | Uint8Array): Promise<string>;
}

/**
 * Uploads chunks in on-demand signed batches of up to 10 parts, skipping any
 * parts already present in `state.completedParts` so disconnected uploads resume cleanly.
 */
export async function uploadMissingParts(params: {
  fileSize: number;
  readSlice: (start: number, end: number) => Blob | Uint8Array;
  state: ResumableUploadState;
  transport: MultipartUploadTransport;
  batchSize?: number;
  maxRetries?: number;
  onPartComplete?: (part: CompletedUploadPart, totalParts: number) => void;
}): Promise<CompletedUploadPart[]> {
  const {
    fileSize,
    readSlice,
    state,
    transport,
    batchSize = 10,
    maxRetries = 3,
    onPartComplete,
  } = params;

  const partSize = state.partSize || PART_SIZE_BYTES;
  const totalParts = Math.max(1, Math.ceil(fileSize / partSize));
  const completedMap = new Map<number, string>(
    state.completedParts.map((p) => [p.partNumber, p.etag])
  );

  const missing: number[] = [];
  for (let p = 1; p <= totalParts; p++) {
    if (!completedMap.has(p)) missing.push(p);
  }

  for (let i = 0; i < missing.length; i += batchSize) {
    const batch = missing.slice(i, i + batchSize);
    const signedUrls = await transport.signParts(state.versionId, batch);

    for (const partNumber of batch) {
      const url = signedUrls[partNumber];
      if (!url) {
        throw new Error(`Missing signed URL for part ${partNumber}`);
      }
      const start = (partNumber - 1) * partSize;
      const end = Math.min(fileSize, start + partSize);
      const slice = readSlice(start, end);

      let etag: string | null = null;
      let lastErr: unknown;
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          etag = await transport.uploadPart(url, slice);
          break;
        } catch (err) {
          lastErr = err;
          if (attempt < maxRetries) {
            await new Promise((r) => setTimeout(r, 150 * attempt));
          }
        }
      }

      if (!etag) {
        throw lastErr instanceof Error
          ? lastErr
          : new Error(`Failed to upload part ${partNumber}`);
      }

      completedMap.set(partNumber, etag);
      const completedPart = { partNumber, etag };
      state.completedParts = Array.from(completedMap.entries())
        .map(([pn, e]) => ({ partNumber: pn, etag: e }))
        .sort((a, b) => a.partNumber - b.partNumber);
      onPartComplete?.(completedPart, totalParts);
    }
  }

  return state.completedParts;
}
