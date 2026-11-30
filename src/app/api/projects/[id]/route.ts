import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteProject, updateProject } from "@/lib/project-store";
import { loadAccessibleProject } from "@/lib/project-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
});

export async function GET(_request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  return NextResponse.json({ project: access.project });
}

export async function PATCH(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid project update" }, { status: 400 });
  }
  if (
    parsed.data.name === undefined &&
    parsed.data.description === undefined
  ) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  try {
    const project = await updateProject(id, parsed.data);
    return NextResponse.json({ project });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update failed" },
      { status: 400 },
    );
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  const ok = await deleteProject(id);
  if (!ok) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
