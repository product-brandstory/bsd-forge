/**
 * Public Forge plans. Customer UI never exposes costCents / margin.
 * priceCents = costCents + margin (internal economics only).
 */

export type PlanId = "starter" | "pro" | "business";

export type PlanDefinition = {
  id: PlanId;
  name: string;
  tagline: string;
  /** What customers pay (USD cents / month). */
  priceCents: number;
  /**
   * Internal capacity cost basis (USD cents / month). Not returned by public APIs.
   * Starter/Pro/Business map to Premium/Super/Ultra-class capacity.
   */
  costCents: number;
  /** null = unlimited */
  maxProjects: number | null;
  maxAgentRunsPerMonth: number | null;
  maxImageGensPerMonth: number | null;
  maxSeats: number | null;
  features: string[];
  highlighted?: boolean;
};

export const PLANS: Record<PlanId, PlanDefinition> = {
  starter: {
    id: "starter",
    name: "Starter",
    tagline: "For solo builders shipping first sites",
    priceCents: 4900,
    costCents: 3000,
    maxProjects: 20,
    maxAgentRunsPerMonth: 100,
    maxImageGensPerMonth: 20,
    maxSeats: 1,
    features: [
      "20 projects",
      "100 agent runs / month",
      "20 image generations / month",
      "1 seat",
      "Static site hosting links",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "For teams shipping every week",
    priceCents: 14900,
    costCents: 10000,
    maxProjects: 50,
    maxAgentRunsPerMonth: 500,
    maxImageGensPerMonth: 100,
    maxSeats: 3,
    highlighted: true,
    features: [
      "50 projects",
      "500 agent runs / month",
      "100 image generations / month",
      "3 seats",
      "Priority agent capacity",
    ],
  },
  business: {
    id: "business",
    name: "Business",
    tagline: "For agencies and product orgs",
    priceCents: 29900,
    costCents: 20000,
    maxProjects: null,
    maxAgentRunsPerMonth: 2000,
    maxImageGensPerMonth: 500,
    maxSeats: 10,
    features: [
      "Unlimited projects",
      "2,000 agent runs / month",
      "500 image generations / month",
      "10 seats",
      "Highest agent capacity",
    ],
  },
};

export const PLAN_IDS = Object.keys(PLANS) as PlanId[];

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === "string" && value in PLANS;
}

export function getPlan(id: PlanId): PlanDefinition {
  return PLANS[id];
}

/** Credits granted when a plan is paid (maps 1:1 to included capacity). */
export function planCredits(plan: PlanDefinition) {
  return {
    agentCredits: plan.maxAgentRunsPerMonth,
    imageCredits: plan.maxImageGensPerMonth,
  };
}

/** Safe for client / public API — strips cost basis. */
export function publicPlan(plan: PlanDefinition) {
  const credits = planCredits(plan);
  return {
    id: plan.id,
    name: plan.name,
    tagline: plan.tagline,
    priceCents: plan.priceCents,
    priceLabel: formatUsd(plan.priceCents),
    maxProjects: plan.maxProjects,
    maxAgentRunsPerMonth: plan.maxAgentRunsPerMonth,
    maxImageGensPerMonth: plan.maxImageGensPerMonth,
    maxSeats: plan.maxSeats,
    agentCredits: credits.agentCredits,
    imageCredits: credits.imageCredits,
    features: plan.features,
    highlighted: Boolean(plan.highlighted),
  };
}

export function listPublicPlans() {
  return PLAN_IDS.map((id) => publicPlan(PLANS[id]));
}

export function formatUsd(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

/** Internal margin helpers — server/admin only. */
export function planMarginCents(plan: PlanDefinition) {
  return plan.priceCents - plan.costCents;
}

export function planMarginBps(plan: PlanDefinition) {
  if (plan.costCents <= 0) return 0;
  return Math.round((planMarginCents(plan) / plan.costCents) * 10_000);
}

export function currentUsagePeriod(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}
