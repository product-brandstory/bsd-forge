import { nanoid } from "nanoid";
import { activatePaidPlan } from "@/lib/accounts";
import { getPlan, isPlanId, type PlanId } from "@/lib/plans";

export function stripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function billingMode(): "stripe" | "local" {
  return stripeConfigured() ? "stripe" : "local";
}

export async function fulfillPlanPayment(input: {
  orgId: string;
  planId: PlanId;
  paymentId?: string;
}) {
  if (!isPlanId(input.planId)) throw new Error("Invalid plan");
  const paymentId = input.paymentId || `pay_${nanoid(16)}`;
  const org = await activatePaidPlan(input.orgId, input.planId, paymentId);
  const plan = getPlan(input.planId);
  return { org, plan, paymentId };
}
