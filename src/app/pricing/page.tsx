"use client";

import Link from "next/link";
import { useState } from "react";
import { PricingCards } from "@/components/billing/PricingCards";
import { ForgeLogo } from "@/components/studio/ForgeLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { checkoutRedirectUrl } from "@/lib/checkout-redirect";

export default function PricingPage() {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSelect(planId: string) {
    setBusyId(planId);
    setError(null);
    try {
      const me = await fetch("/api/auth/me");
      if (!me.ok) {
        window.location.href = `/signup?next=${encodeURIComponent(`/billing/pay?plan=${planId}`)}`;
        return;
      }
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        url?: string;
      } | null;
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "Could not start checkout");
      }
      window.location.href = checkoutRedirectUrl(data.url, planId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start checkout");
      setBusyId(null);
    }
  }

  return (
    <main className="studio-shell min-h-dvh px-6 py-8">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <ForgeLogo showStudio={false} />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/login" className="btn btn-ghost px-4 py-2 text-sm">
            Sign in
          </Link>
          <Link href="/signup" className="btn btn-primary px-4 py-2 text-sm">
            Get started
          </Link>
        </div>
      </div>

      <div className="mx-auto mt-12 w-full max-w-5xl text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Simple plans for shipping with agents
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-ink-soft">
          Pay for a plan, get those credits in your account, and land in your
          studio dashboard.
        </p>
      </div>

      <div className="mx-auto mt-10 w-full max-w-5xl">
        <PricingCards
          selectable
          busyId={busyId}
          onSelect={onSelect}
          ctaLabel="Pay & open dashboard"
        />
        {error ? (
          <p className="mt-4 text-center text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <p className="mx-auto mt-10 max-w-5xl text-center text-sm text-ink-soft">
        Already have an account?{" "}
        <Link href="/login?next=/plans" className="font-medium text-ink underline">
          Sign in
        </Link>{" "}
        to pay and unlock credits.
      </p>
    </main>
  );
}
