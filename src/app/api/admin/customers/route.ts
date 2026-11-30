import { NextResponse } from "next/server";
import { getOrgUsage, listOrgs, listUsers } from "@/lib/accounts";
import {
  getPlan,
  planMarginBps,
  planMarginCents,
  publicPlan,
} from "@/lib/plans";
import { countProjectsForOrg } from "@/lib/project-store";
import { requireSuperAdmin } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gated = await requireSuperAdmin();
  if (!gated.ok) {
    return NextResponse.json({ error: gated.error }, { status: gated.status });
  }

  const [orgs, users] = await Promise.all([listOrgs(), listUsers()]);

  const customers = await Promise.all(
    orgs.map(async (org) => {
      const owner = users.find((u) => u.id === org.ownerUserId);
      const members = users.filter((u) => u.orgId === org.id);
      const usage = await getOrgUsage(org.id);
      const projectCount = await countProjectsForOrg(org.id);
      const plan = org.planId ? getPlan(org.planId) : null;
      return {
        org: {
          id: org.id,
          name: org.name,
          planId: org.planId,
          status: org.status,
          billingStatus: org.billingStatus,
          agentCredits: org.agentCredits,
          imageCredits: org.imageCredits,
          paidAt: org.paidAt,
          createdAt: org.createdAt,
        },
        owner: owner
          ? {
              id: owner.id,
              email: owner.email,
              name: owner.name,
              role: owner.role,
              createdAt: owner.createdAt,
              lastLoginAt: owner.lastLoginAt,
            }
          : null,
        memberCount: members.length,
        projectCount,
        usage,
        plan: plan ? publicPlan(plan) : null,
        economics: plan
          ? {
              costCents: plan.costCents,
              priceCents: plan.priceCents,
              marginCents: planMarginCents(plan),
              marginBps: planMarginBps(plan),
            }
          : null,
      };
    }),
  );

  customers.sort((a, b) => b.org.createdAt.localeCompare(a.org.createdAt));

  return NextResponse.json({
    customers,
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      orgId: u.orgId,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
    })),
  });
}
