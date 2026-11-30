import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** @deprecated Use POST /api/billing/checkout then confirm payment. */
export async function POST() {
  return NextResponse.json(
    {
      error: "Payment required. Use /api/billing/checkout to pay and unlock credits.",
      checkout: "/api/billing/checkout",
    },
    { status: 402 },
  );
}
