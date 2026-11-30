import { NextResponse } from "next/server";
import { listPublicPlans } from "@/lib/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ plans: listPublicPlans() });
}
