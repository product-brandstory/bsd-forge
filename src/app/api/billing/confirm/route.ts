import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { z } from "zod";
import { activatePaidPlan } from "@/lib/accounts";
import { stripeConfigured } from "@/lib/billing";
import { getPlan, isPlanId, planCredits, publicPlan } from "@/lib/plans";
import { requireSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  planId: z.string().optional(),
  sessionId: z.string().optional(),
});

function paidResponse(org: Awaited<ReturnType<typeof activatePaidPlan>>) {
  if (!org.planId || !isPlanId(org.planId)) {
    throw new Error("Plan activation failed");
  }
  const plan = getPlan(org.planId);
  return NextResponse.json({
    ok: true,
    redirect: "/studio",
    plan: publicPlan(plan),
    credits: planCredits(plan),
    org: {
      id: org.id,
      planId: org.planId,
      billingStatus: org.billingStatus,
      agentCredits: org.agentCredits,
      imageCredits: org.imageCredits,
    },
  });
}

export async function POST(request: Request) {
  const gated = await requireSession();
  if (!gated.ok) {
    return NextResponse.json({ error: gated.error }, { status: gated.status });
  }
  if (!gated.session.user?.orgId) {
    return NextResponse.json({ error: "Account required" }, { status: 400 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const orgId = gated.session.user.orgId;

  try {
    if (parsed.data.sessionId && stripeConfigured()) {
      const Stripe = (await import("stripe")).default;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
      const session = await stripe.checkout.sessions.retrieve(
        parsed.data.sessionId,
      );
      if (session.payment_status !== "paid") {
        return NextResponse.json(
          { error: "Payment not completed" },
          { status: 402 },
        );
      }
      const planId = session.metadata?.planId;
      const metaOrg = session.metadata?.orgId;
      if (!planId || !isPlanId(planId)) {
        return NextResponse.json(
          { error: "Invalid session plan" },
          { status: 400 },
        );
      }
      if (metaOrg && metaOrg !== orgId) {
        return NextResponse.json({ error: "Session mismatch" }, { status: 403 });
      }
      const org = await activatePaidPlan(
        orgId,
        planId,
        String(session.payment_intent || session.id),
      );
      return paidResponse(org);
    }

    if (!parsed.data.planId || !isPlanId(parsed.data.planId)) {
      return NextResponse.json({ error: "planId required" }, { status: 400 });
    }

    if (typeof activatePaidPlan !== "function") {
      return NextResponse.json(
        { error: "Billing module not ready — refresh and try again" },
        { status: 503 },
      );
    }

    const org = await activatePaidPlan(
      orgId,
      parsed.data.planId,
      `pay_${nanoid(16)}`,
    );
    return paidResponse(org);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Payment failed";
    const clean = message.includes("TURBOPACK")
      ? "Payment failed — refresh the page and try again"
      : message;
    return NextResponse.json({ error: clean }, { status: 400 });
  }
}
