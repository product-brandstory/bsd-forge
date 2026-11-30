import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCanCreateProject } from "@/lib/accounts";
import {
  countProjectsForOrg,
  createProject,
  listProjectsForOrg,
} from "@/lib/project-store";
import { requireSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().optional(),
});

/**
 * Studio dashboard is always per-account (org-scoped).
 * Cross-customer visibility belongs on /admin only — never here.
 */
export async function GET() {
  const gated = await requireSession();
  if (!gated.ok) {
    return NextResponse.json({ error: gated.error }, { status: gated.status });
  }

  const orgId = gated.session.user?.orgId;
  if (!orgId || orgId === "legacy") {
    return NextResponse.json({ projects: [] });
  }

  const projects = await listProjectsForOrg(orgId);
  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const gated = await requireSession();
  if (!gated.ok) {
    return NextResponse.json({ error: gated.error }, { status: gated.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Project name is required" },
      { status: 400 },
    );
  }

  const { session } = gated;
  const orgId = session.user?.orgId;
  const userId = session.user?.id;

  if (!orgId || orgId === "legacy" || !userId || userId === "legacy") {
    return NextResponse.json(
      { error: "Sign in with an account to create projects" },
      { status: 401 },
    );
  }

  // Super admins still use their own org workspace in studio; skip paid-plan gate only.
  if (!session.isSuperAdmin) {
    const count = await countProjectsForOrg(orgId);
    const check = await assertCanCreateProject(orgId, count);
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.code === "limit" ? 402 : 403 },
      );
    }
  }

  const project = await createProject({
    ...parsed.data,
    orgId,
    createdByUserId: userId,
  });
  return NextResponse.json({ project }, { status: 201 });
}
