export type SignedReadKind = "video" | "poster" | "sprite" | "download";

export interface CompletedPart {
  partNumber: number;
  etag: string;
}

export interface HeadObjectResult {
  exists: boolean;
  sizeBytes: number;
  contentType?: string;
}

export interface SignedUrlResult {
  url: string;
  expiresAt: string;
}

export interface StorageProvider {
  readonly providerName: "local" | "s3" | "gdrive";

  initMultipartUpload(params: {
    key: string;
    contentType: string;
    cacheControl?: string;
  }): Promise<{ uploadId: string }>;

  getUploadPartUrl(params: {
    key: string;
    uploadId: string;
    partNumber: number;
    expiresInSeconds?: number;
  }): Promise<SignedUrlResult>;

  completeMultipartUpload(params: {
    key: string;
    uploadId: string;
    parts: CompletedPart[];
  }): Promise<void>;

  abortMultipartUpload(params: {
    key: string;
    uploadId: string;
  }): Promise<void>;

  getSignedReadUrl(params: {
    key: string;
    kind: SignedReadKind;
    expiresInSeconds?: number;
    downloadFilename?: string;
  }): Promise<SignedUrlResult>;

  headObject(key: string): Promise<HeadObjectResult>;

  putObject(params: {
    key: string;
    body: Uint8Array;
    contentType: string;
    cacheControl?: string;
  }): Promise<void>;

  deleteObjects(keys: string[]): Promise<void>;
}

/**
 * Floors a timestamp to the start of the current 2-hour UTC window so
 * poster/sprite presigned URLs are deterministic and hit browser HTTP cache.
 */
export function floorToTwoHourWindow(nowMs = Date.now()): Date {
  const twoHoursMs = 7_200_000;
  return new Date(Math.floor(nowMs / twoHoursMs) * twoHoursMs);
}
