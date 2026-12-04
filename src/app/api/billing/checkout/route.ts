import { NextResponse } from "next/server";
import { z } from "zod";
import { billingMode, stripeConfigured } from "@/lib/billing";
import { getPlan, isPlanId } from "@/lib/plans";
import { getPublicOrigin } from "@/lib/public-origin";
import { requireSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  planId: z.string(),
});

export async function POST(request: Request) {
  const gated = await requireSession();
  if (!gated.ok) {
    return NextResponse.json({ error: gated.error }, { status: gated.status });
  }
  if (!gated.session.user || !gated.session.org) {
    return NextResponse.json({ error: "Account required" }, { status: 400 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success || !isPlanId(parsed.data.planId)) {
    return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
  }

  const plan = getPlan(parsed.data.planId);
  // Never use request.url origin — inside Docker that is often http://0.0.0.0:3000.
  const origin = getPublicOrigin(request);

  if (stripeConfigured()) {
    try {
      const Stripe = (await import("stripe")).default;
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: gated.session.user.email,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: plan.priceCents,
              product_data: {
                name: `Forge ${plan.name}`,
                description: `${plan.name} plan — agent + image credits`,
              },
            },
          },
        ],
        metadata: {
          orgId: gated.session.user.orgId,
          userId: gated.session.user.id,
          planId: plan.id,
        },
        success_url: `${origin}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/plans?canceled=1`,
      });
      if (!session.url) {
        throw new Error("Could not start Stripe checkout");
      }
      return NextResponse.json({
        mode: "stripe",
        url: session.url,
        planId: plan.id,
      });
    } catch {
      // Fall through to local pay page if Stripe SDK/keys fail
    }
  }

  // Relative path keeps the browser on the current public host (forge.brandstory.ai).
  return NextResponse.json({
    mode: billingMode(),
    url: `/billing/pay?plan=${plan.id}`,
    planId: plan.id,
    priceCents: plan.priceCents,
  });
}
