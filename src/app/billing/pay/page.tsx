"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { ForgeLogo } from "@/components/studio/ForgeLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

type PlanInfo = {
  id: string;
  name: string;
  priceLabel: string;
  priceCents: number;
  agentCredits: number | null;
  imageCredits: number | null;
  features: string[];
};

function PayForm() {
  const router = useRouter();
  const params = useSearchParams();
  const planId = params.get("plan") || "";
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const me = await fetch("/api/auth/me");
      if (!me.ok) {
        router.replace(`/login?next=/billing/pay?plan=${encodeURIComponent(planId)}`);
        return;
      }
      const res = await fetch("/api/plans");
      const data = (await res.json()) as { plans?: PlanInfo[] };
      const found = data.plans?.find((p) => p.id === planId) ?? null;
      if (!cancelled) {
        if (!found) setError("Unknown plan");
        else setPlan(found);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [planId, router]);

  async function onPay(e: FormEvent) {
    e.preventDefault();
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: plan.id }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        redirect?: string;
      } | null;
      if (!res.ok) {
        const raw = data?.error || "Payment failed";
        throw new Error(
          raw.includes("TURBOPACK") || raw.includes("is not a function")
            ? "Payment failed — refresh and try again"
            : raw,
        );
      }
      router.replace(data?.redirect || "/studio");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={onPay}
      className="w-full max-w-lg rounded-3xl border border-line bg-surface p-8 shadow-[var(--shadow)]"
    >
      <ForgeLogo href="" showStudio />
      <h1 className="mt-6 text-2xl font-semibold text-ink">Complete payment</h1>
      <p className="mt-2 text-sm text-ink-soft">
        Pay for your plan to unlock credits and open your studio dashboard.
      </p>

      {plan ? (
        <div className="mt-6 rounded-2xl border border-line px-4 py-4">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <p className="font-semibold text-ink">{plan.name}</p>
              <p className="mt-1 text-sm text-ink-soft">
                {plan.agentCredits == null
                  ? "Unlimited agent credits"
                  : `${plan.agentCredits} agent credits`}
                {" · "}
                {plan.imageCredits == null
                  ? "Unlimited image credits"
                  : `${plan.imageCredits} image credits`}
              </p>
            </div>
            <p className="text-2xl font-semibold text-ink">{plan.priceLabel}</p>
          </div>
        </div>
      ) : (
        <p className="mt-6 text-sm text-ink-soft">Loading plan…</p>
      )}

      {error ? (
        <p className="mt-4 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        className="btn btn-primary mt-6 w-full"
        disabled={busy || !plan}
      >
        {busy
          ? "Processing…"
          : plan
            ? `Pay ${plan.priceLabel} → open dashboard`
            : "Pay"}
      </button>

      <p className="mt-4 text-center text-sm text-ink-soft">
        <Link href="/plans" className="underline">
          Choose a different plan
        </Link>
      </p>
    </form>
  );
}

export default function BillingPayPage() {
  return (
    <div className="studio-shell relative grid min-h-dvh place-items-center px-6">
      <div className="absolute right-5 top-5 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>
      <Suspense fallback={<div className="text-sm text-ink-soft">Loading…</div>}>
        <PayForm />
      </Suspense>
    </div>
  );
}
