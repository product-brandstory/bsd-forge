import { NextResponse } from "next/server";
import { buildCustomerSnapshot } from "@/lib/accounts";
import { countProjectsForOrg } from "@/lib/project-store";
import { requireSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gated = await requireSession();
  if (!gated.ok) {
    return NextResponse.json({ error: gated.error }, { status: gated.status });
  }

  const { session } = gated;
  if (!session.user) {
    return NextResponse.json({
      ok: true,
      legacyAdmin: true,
      user: {
        id: "legacy",
        email: session.payload.u || "admin",
        name: session.payload.u || "Admin",
        role: "super_admin",
        orgId: "legacy",
      },
      org: null,
      plan: null,
      usage: null,
      projectCount: 0,
      needsPlan: false,
    });
  }

  const snap = await buildCustomerSnapshot(session.user.id);
  if (!snap) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const projectCount = await countProjectsForOrg(session.user.orgId);
  const needsPlan =
    session.user.role !== "super_admin" &&
    (snap.org.planId == null || snap.org.billingStatus !== "active");
  return NextResponse.json({
    ok: true,
    ...snap,
    projectCount,
    needsPlan,
  });
}
