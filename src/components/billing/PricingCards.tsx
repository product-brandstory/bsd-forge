"use client";

import { useEffect, useState } from "react";

export type PublicPlanCard = {
  id: string;
  name: string;
  tagline: string;
  priceCents: number;
  priceLabel: string;
  maxProjects: number | null;
  maxAgentRunsPerMonth: number | null;
  maxImageGensPerMonth: number | null;
  maxSeats: number | null;
  agentCredits?: number | null;
  imageCredits?: number | null;
  features: string[];
  highlighted?: boolean;
};

type Props = {
  selectable?: boolean;
  selectedId?: string | null;
  busyId?: string | null;
  onSelect?: (planId: string) => void;
  ctaLabel?: string;
};

export function PricingCards({
  selectable = false,
  selectedId = null,
  busyId = null,
  onSelect,
  ctaLabel = "Pay & open dashboard",
}: Props) {
  const [plans, setPlans] = useState<PublicPlanCard[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/plans");
        const data = (await res.json()) as { plans?: PublicPlanCard[] };
        if (!cancelled) setPlans(data.plans ?? []);
      } catch {
        if (!cancelled) setError("Could not load plans");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return <p className="text-sm text-danger">{error}</p>;
  }

  if (!plans.length) {
    return <p className="text-sm text-ink-soft">Loading plans…</p>;
  }

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {plans.map((plan) => {
        const active = selectedId === plan.id;
        return (
          <article
            key={plan.id}
            className={`flex flex-col rounded-3xl border bg-surface p-6 shadow-[var(--shadow)] ${
              plan.highlighted
                ? "border-[color-mix(in_oklab,var(--mint)_55%,var(--line))]"
                : "border-line"
            }`}
          >
            {plan.highlighted ? (
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-mint">
                Most popular
              </p>
            ) : (
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-transparent">
                .
              </p>
            )}
            <h3 className="text-xl font-semibold text-ink">{plan.name}</h3>
            <p className="mt-1 text-sm text-ink-soft">{plan.tagline}</p>
            <p className="mt-5 text-3xl font-semibold text-ink">
              {plan.priceLabel}
              <span className="text-base font-normal text-ink-soft">/mo</span>
            </p>
            <p className="mt-4 text-sm text-ink">
              <span className="font-semibold">
                {plan.agentCredits == null
                  ? "Unlimited"
                  : plan.agentCredits.toLocaleString()}
              </span>{" "}
              <span className="text-ink-soft">agent credits</span>
              {" · "}
              <span className="font-semibold">
                {plan.imageCredits == null
                  ? "Unlimited"
                  : plan.imageCredits.toLocaleString()}
              </span>{" "}
              <span className="text-ink-soft">image credits</span>
            </p>
            <ul className="mt-4 flex-1 space-y-2 text-sm text-ink-soft">
              {plan.features.map((f) => (
                <li key={f}>• {f}</li>
              ))}
            </ul>
            {selectable ? (
              <button
                type="button"
                className={`btn mt-6 w-full ${
                  plan.highlighted ? "btn-primary" : "btn-ghost"
                }`}
                disabled={Boolean(busyId) || active}
                onClick={() => onSelect?.(plan.id)}
              >
                {busyId === plan.id
                  ? "Redirecting…"
                  : active
                    ? "Current plan"
                    : ctaLabel}
              </button>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
