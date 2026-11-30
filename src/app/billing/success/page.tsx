"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ForgeLogo } from "@/components/studio/ForgeLogo";

function SuccessInner() {
  const router = useRouter();
  const params = useSearchParams();
  const sessionId = params.get("session_id");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/billing/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            sessionId ? { sessionId } : { planId: params.get("plan") },
          ),
        });
        const data = (await res.json().catch(() => null)) as {
          error?: string;
          redirect?: string;
        } | null;
        if (!res.ok) throw new Error(data?.error || "Could not activate plan");
        if (!cancelled) {
          router.replace(data?.redirect || "/studio");
          router.refresh();
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Activation failed");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params, router, sessionId]);

  return (
    <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 text-center shadow-[var(--shadow)]">
      <ForgeLogo href="" showStudio />
      <h1 className="mt-6 text-xl font-semibold text-ink">
        {error ? "Payment issue" : "Activating your plan…"}
      </h1>
      <p className="mt-2 text-sm text-ink-soft">
        {error
          ? error
          : "Credits are being added. Taking you to your dashboard."}
      </p>
      {error ? (
        <button
          type="button"
          className="btn btn-primary mt-6"
          onClick={() => router.replace("/plans")}
        >
          Back to plans
        </button>
      ) : null}
    </div>
  );
}

export default function BillingSuccessPage() {
  return (
    <div className="studio-shell grid min-h-dvh place-items-center px-6">
      <Suspense fallback={<div className="text-sm text-ink-soft">Loading…</div>}>
        <SuccessInner />
      </Suspense>
    </div>
  );
}
