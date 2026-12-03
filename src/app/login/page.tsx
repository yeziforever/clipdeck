"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { BRAND } from "@/lib/brand";
import { ClipDeckLogo } from "@/components/shell/ClipDeckLogo";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<"signin" | "signup">(
    searchParams.get("mode") === "signup" ? "signup" : "signin"
  );

  useEffect(() => {
    if (searchParams.get("mode") === "signup") {
      setMode("signup");
    }
  }, [searchParams]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const navigateToFirstProject = async () => {
    const wsRes = await fetch("/api/workspaces");
    if (!wsRes.ok) {
      throw new Error("Signed in, but could not load workspaces.");
    }
    const wsData = (await wsRes.json()) as {
      workspaces: Array<{ id: string; name: string }>;
    };

    let workspaceId = wsData.workspaces[0]?.id;
    if (!workspaceId) {
      const createWs = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() ? `${name.trim()}'s Studio` : "My Studio",
        }),
      });
      if (!createWs.ok) throw new Error("Failed to initialize workspace.");
      const created = (await createWs.json()) as { workspace: { id: string } };
      workspaceId = created.workspace.id;
    }

    const projRes = await fetch(
      `/api/projects?workspaceId=${encodeURIComponent(workspaceId)}`
    );
    const projData = (await projRes.json()) as {
      projects: Array<{ id: string }>;
    };

    let projectId = projData.projects[0]?.id;
    if (!projectId) {
      const createProj = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          name: "My First Project",
        }),
      });
      if (!createProj.ok) throw new Error("Failed to initialize project.");
      const created = (await createProj.json()) as { project: { id: string } };
      projectId = created.project.id;
    }

    router.push(`/projects/${projectId}?workspaceId=${workspaceId}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const trimmedEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
        setError("Please enter a valid email address.");
        return;
      }

      if (mode === "signup") {
        const trimmedName = name.trim();
        if (
          trimmedName.length < 2 ||
          trimmedName.length > 60 ||
          trimmedName.includes("@") ||
          !/^[\p{L}][\p{L}\s'.-]{1,59}$/u.test(trimmedName)
        ) {
          setError(
            "Please enter your real name (2–60 letters, not an email address)."
          );
          return;
        }
        if (
          password.length < 8 ||
          !/[A-Za-z]/.test(password) ||
          !/[0-9]/.test(password)
        ) {
          setError(
            "Password must be at least 8 characters and include both letters and numbers."
          );
          return;
        }

        const res = await authClient.signUp.email({
          name: trimmedName,
          email: trimmedEmail,
          password,
        });
        if (res.error) {
          setError(res.error.message ?? "Sign up failed.");
          return;
        }
      } else {
        const res = await authClient.signIn.email({
          email: trimmedEmail,
          password,
        });
        if (res.error) {
          setError(res.error.message ?? "Invalid email or password.");
          return;
        }
      }

      const nextPath = searchParams.get("next");
      if (nextPath && nextPath.startsWith("/")) {
        router.push(nextPath);
        return;
      }
      await navigateToFirstProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-ambient-bg flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-border-strong bg-sidebar p-6 shadow-2xl">
        <div className="mb-5 flex items-center gap-2.5">
          <ClipDeckLogo size="md" />
          <div>
            <h1 className="text-sm font-bold tracking-tight text-text-primary">
              {BRAND.name}
            </h1>
            <p className="text-xs text-text-secondary">
              {mode === "signin"
                ? "Sign in to your review studio"
                : "Create your free studio workspace"}
            </p>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-surface p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
            }}
            className={`rounded-md py-1.5 font-medium transition-colors ${
              mode === "signin"
                ? "bg-surface-hover text-text-primary"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`rounded-md py-1.5 font-medium transition-colors ${
              mode === "signup"
                ? "bg-surface-hover text-text-primary"
                : "text-text-secondary hover:text-text-primary"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "signup" ? (
            <div>
              <label
                htmlFor="auth-name"
                className="mb-1 block text-xs font-medium text-text-secondary"
              >
                Your Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
              />
            </div>
          ) : null}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="editor@studio.com"
              className="h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-md bg-danger-bg px-3 py-2 text-xs text-danger-fg"
            >
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-md bg-cta text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {mode === "signin" ? "Sign In" : "Create Studio Account"}
          </button>
        </form>

        <div className="mt-4 border-t border-border-subtle pt-3 text-center">
          <button
            type="button"
            onClick={() => router.push("/?home=1")}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-text-secondary transition-colors hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </button>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-canvas">
          <Loader2 className="h-5 w-5 animate-spin text-accent" />
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
