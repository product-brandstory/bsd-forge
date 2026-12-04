"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { PricingCards } from "@/components/billing/PricingCards";
import { ForgeLogo } from "@/components/studio/ForgeLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { checkoutRedirectUrl } from "@/lib/checkout-redirect";

function PlansInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canceled = params.get("canceled") === "1";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) {
        router.replace("/login?next=/plans");
        return;
      }
      const data = (await res.json()) as {
        org?: { planId?: string | null; billingStatus?: string };
      };
      if (!cancelled) {
        setSelectedId(
          data.org?.billingStatus === "active" ? data.org.planId ?? null : null,
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function onSelect(planId: string) {
    setBusyId(planId);
    setError(null);
    try {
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
        <ForgeLogo href="" showStudio />
        <ThemeToggle />
      </div>

      <div className="mx-auto mt-10 w-full max-w-5xl text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">
          Choose your plan
        </h1>
        <p className="mt-2 text-ink-soft">
          Pay to unlock credits, then go straight to your studio dashboard.
        </p>
        {canceled ? (
          <p className="mt-3 text-sm text-danger">
            Checkout canceled — pick a plan when you are ready.
          </p>
        ) : null}
      </div>

      <div className="mx-auto mt-8 w-full max-w-5xl">
        <PricingCards
          selectable
          selectedId={selectedId}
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
    </main>
  );
}

export default function PlansPage() {
  return (
    <Suspense fallback={<div className="studio-shell min-h-dvh" />}>
      <PlansInner />
    </Suspense>
  );
}
