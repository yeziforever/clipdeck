"use client";

import { useEffect, useRef } from "react";

interface CommentPollingOptions {
  enabled: boolean;
  intervalMs?: number;
  onPoll: () => Promise<void> | void;
}

/**
 * Visibility-aware 15-second comment polling hook.
 * Automatically pauses when the browser tab is hidden to conserve $0 Neon compute hours.
 */
export function useCommentPolling({
  enabled,
  intervalMs = 15_000,
  onPoll,
}: CommentPollingOptions): void {
  const pollRef = useRef(onPoll);
  pollRef.current = onPoll;

  useEffect(() => {
    if (!enabled) return;

    let timerId: number | null = null;

    const runIfVisible = () => {
      if (document.visibilityState === "visible") {
        void pollRef.current();
      }
    };

    const start = () => {
      if (timerId !== null) window.clearInterval(timerId);
      timerId = window.setInterval(runIfVisible, intervalMs);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void pollRef.current();
        start();
      } else if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    };

    start();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      if (timerId !== null) window.clearInterval(timerId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled, intervalMs]);
}
