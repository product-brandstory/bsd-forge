"use client";

import Link from "next/link";
import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ForgeLogo } from "@/components/studio/ForgeLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        needsPlan?: boolean;
        user?: { role?: string };
      } | null;
      if (!res.ok) {
        throw new Error(data?.error || "Login failed");
      }
      if (data?.needsPlan) {
        router.replace("/plans");
        router.refresh();
        return;
      }
      const nextRaw = params.get("next") || "/studio";
      const next =
        nextRaw.startsWith("/") && !nextRaw.startsWith("//")
          ? nextRaw
          : "/studio";
      if (data?.user?.role === "super_admin" && next === "/studio") {
        router.replace("/admin");
      } else {
        router.replace(next);
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 shadow-[var(--shadow)]"
    >
      <ForgeLogo href="" showStudio />
      <p className="mt-3 text-sm text-ink-soft">
        Sign in to your Forge account to continue.
      </p>

      <label className="mt-6 block">
        <span className="mb-1.5 block text-sm font-medium text-ink">Email</span>
        <input
          className="field"
          type="text"
          name="email"
          autoFocus
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com or admin"
        />
      </label>

      <label className="mt-4 block">
        <span className="mb-1.5 block text-sm font-medium text-ink">
          Password
        </span>
        <input
          className="field"
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
        />
      </label>

      {error ? (
        <p className="mt-3 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        className="btn btn-primary mt-6 w-full"
        disabled={busy || !email.trim() || !password}
      >
        {busy ? "Signing in…" : "Sign in"}
      </button>

      <p className="mt-4 text-center text-sm text-ink-soft">
        New here?{" "}
        <Link href="/signup" className="font-medium text-ink underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="studio-shell relative grid min-h-dvh place-items-center px-6">
      <div className="absolute right-5 top-5 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>
      <Suspense fallback={<div className="text-sm text-ink-soft">Loading…</div>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
