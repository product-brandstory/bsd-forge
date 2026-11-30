"use client";

import Link from "next/link";
import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ForgeLogo } from "@/components/studio/ForgeLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        needsPlan?: boolean;
        user?: { role?: string };
      } | null;
      if (!res.ok) {
        throw new Error(data?.error || "Signup failed");
      }

      const next = params.get("next");
      if (next?.startsWith("/")) {
        router.replace(next);
      } else if (data?.needsPlan) {
        router.replace("/plans");
      } else if (data?.user?.role === "super_admin") {
        router.replace("/admin");
      } else {
        router.replace("/studio");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed");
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
        Create your Forge account, pay for a plan, and open your dashboard with
        credits ready.
      </p>

      <label className="mt-6 block">
        <span className="mb-1.5 block text-sm font-medium text-ink">Name</span>
        <input
          className="field"
          type="text"
          name="name"
          autoFocus
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
        />
      </label>

      <label className="mt-4 block">
        <span className="mb-1.5 block text-sm font-medium text-ink">Email</span>
        <input
          className="field"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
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
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 characters"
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
        disabled={busy || !name.trim() || !email.trim() || password.length < 8}
      >
        {busy ? "Creating account…" : "Create account"}
      </button>

      <p className="mt-4 text-center text-sm text-ink-soft">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-ink underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export default function SignupPage() {
  return (
    <div className="studio-shell relative grid min-h-dvh place-items-center px-6">
      <div className="absolute right-5 top-5 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>
      <Suspense fallback={<div className="text-sm text-ink-soft">Loading…</div>}>
        <SignupForm />
      </Suspense>
    </div>
  );
}
