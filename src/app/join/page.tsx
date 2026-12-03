"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { ClipDeckLogo } from "@/components/shell/ClipDeckLogo";

function JoinWorkspaceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError("Missing workspace invite token.");
      return;
    }

    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch("/api/workspaces/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });

        if (res.status === 401) {
          const next = `/join?token=${encodeURIComponent(token)}`;
          router.replace(`/login?mode=signup&next=${encodeURIComponent(next)}`);
          return;
        }

        const data = (await res.json().catch(() => ({}))) as {
          workspaceId?: string;
          projectId?: string | null;
          error?: string;
        };

        if (!res.ok) {
          if (!cancelled) {
            setError(data.error ?? "Could not join workspace.");
          }
          return;
        }

        if (data.projectId && data.workspaceId) {
          router.replace(
            `/projects/${data.projectId}?workspaceId=${data.workspaceId}`
          );
        } else {
          router.replace("/");
        }
      } catch {
        if (!cancelled) setError("Network error while joining workspace.");
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [router, token]);

  return (
    <main className="auth-ambient-bg flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-border-strong bg-sidebar p-6 text-center shadow-2xl">
        <div className="mb-4 flex justify-center">
          <ClipDeckLogo size="md" />
        </div>
        {error ? (
          <>
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-danger-bg text-danger-fg">
              <AlertCircle className="h-5 w-5" />
            </div>
            <h1 className="text-sm font-semibold text-text-primary">
              Invite Link Issue
            </h1>
            <p className="mt-1.5 text-xs text-text-secondary">{error}</p>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="mt-4 inline-flex h-9 cursor-pointer items-center justify-center rounded-md bg-cta px-4 text-xs font-semibold text-cta-ink hover:bg-cta-hover"
            >
              Back to Home
            </button>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-accent" />
            <h1 className="mt-3 text-sm font-semibold text-text-primary">
              Joining Workspace…
            </h1>
            <p className="mt-1 text-xs text-text-secondary">
              Setting up your shared project access.
            </p>
          </>
        )}
      </div>
    </main>
  );
}

export default function JoinWorkspacePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-canvas">
          <Loader2 className="h-5 w-5 animate-spin text-accent" />
        </main>
      }
    >
      <JoinWorkspaceContent />
    </Suspense>
  );
}
