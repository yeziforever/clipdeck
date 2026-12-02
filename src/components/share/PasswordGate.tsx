"use client";

import { useState } from "react";
import { Film, Lock } from "lucide-react";
import { BRAND } from "@/lib/brand";

interface PasswordGateProps {
  projectName: string;
  demoPassword: string;
  onUnlock: (guestName: string) => void;
}

export function PasswordGate({
  projectName,
  demoPassword,
  onUnlock,
}: PasswordGateProps) {
  const [guestName, setGuestName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = guestName.trim();
    if (!trimmedName) {
      setError("Please enter your name so the editor knows who left feedback.");
      return;
    }
    if (password !== demoPassword) {
      setError(`Incorrect password. (Phase 0 demo password: ${demoPassword})`);
      return;
    }
    setError(null);
    onUnlock(trimmedName);
  };

  return (
    <main className="auth-ambient-bg flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-border-strong bg-sidebar p-6 shadow-2xl">
        <div className="mb-5 flex items-center gap-2.5">
          <div className="brand-gradient-tile flex h-9 w-9 items-center justify-center rounded-lg text-cta-ink">
            <Film className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              {BRAND.name} Review
            </p>
            <h1 className="text-sm font-semibold text-text-primary">
              {projectName}
            </h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="guest-name"
              className="mb-1 block text-xs font-medium text-text-secondary"
            >
              Your Name
            </label>
            <input
              id="guest-name"
              type="text"
              required
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="e.g. Sarah (Client)"
              className="h-9 w-full rounded-md border border-border-subtle bg-surface px-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="share-password"
              className="mb-1 flex items-center gap-1.5 text-xs font-medium text-text-secondary"
            >
              <Lock className="h-3 w-3" />
              Review Password
            </label>
            <input
              id="share-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="h-9 w-full rounded-md border border-border-subtle bg-surface px-3 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-text-muted">
              Phase 0 demo password:{" "}
              <code className="font-mono text-text-secondary">{demoPassword}</code>
            </p>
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
            className="h-9 w-full rounded-md bg-cta text-xs font-semibold text-cta-ink transition-colors hover:bg-cta-hover"
          >
            Enter Review Room
          </button>
        </form>
      </div>
    </main>
  );
}
