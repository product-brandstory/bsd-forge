import { NextResponse } from "next/server";
import { z } from "zod";
import { setOrgPlan, setOrgStatus } from "@/lib/accounts";
import { isPlanId } from "@/lib/plans";
import { requireSuperAdmin } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  status: z.enum(["active", "suspended"]).optional(),
  planId: z.string().optional(),
});

export async function PATCH(request: Request, context: Ctx) {
  const gated = await requireSuperAdmin();
  if (!gated.ok) {
    return NextResponse.json({ error: gated.error }, { status: gated.status });
  }

  const { id } = await context.params;
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid patch" }, { status: 400 });
  }

  try {
    let org = null;
    if (parsed.data.status) {
      org = await setOrgStatus(id, parsed.data.status);
    }
    if (parsed.data.planId) {
      if (!isPlanId(parsed.data.planId)) {
        return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
      }
      org = await setOrgPlan(id, parsed.data.planId);
    }
    if (!org) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }
    return NextResponse.json({ ok: true, org });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update failed" },
      { status: 400 },
    );
  }
}
