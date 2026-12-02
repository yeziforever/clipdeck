export interface UrlRecoveryResult {
  recovered: boolean;
  newUrl?: string;
  restoreTimeSec?: number;
  error?: string;
}

/**
 * Handles mid-playback 60-minute presigned URL expiry without losing playhead position.
 * Caps retries at `maxRetries` (default 2) before surfacing an error banner.
 */
export function createUrlRecoveryController(params: {
  maxRetries?: number;
  refreshUrl: () => Promise<string>;
}) {
  const maxRetries = params.maxRetries ?? 2;
  let retries = 0;

  return {
    getRetryCount(): number {
      return retries;
    },
    reset(): void {
      retries = 0;
    },
    async handleMediaError(lastKnownTimeSec: number): Promise<UrlRecoveryResult> {
      if (retries >= maxRetries) {
        return {
          recovered: false,
          error: "Video stream failed after maximum recovery attempts.",
        };
      }
      retries += 1;
      try {
        const newUrl = await params.refreshUrl();
        return {
          recovered: true,
          newUrl,
          restoreTimeSec: Math.max(0, lastKnownTimeSec),
        };
      } catch (err) {
        return {
          recovered: false,
          error:
            err instanceof Error
              ? err.message
              : "Failed to refresh signed media URL.",
        };
      }
    },
  };
}
