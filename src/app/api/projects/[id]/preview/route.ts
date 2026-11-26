import { NextResponse } from "next/server";
import {
  getPreviewState,
  startPreview,
  stopPreview,
} from "@/lib/preview-runner";
import { getProject } from "@/lib/project-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  return NextResponse.json({ preview: getPreviewState(id) });
}

export async function POST(_request: Request, context: Ctx) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const preview = await startPreview(id);
  if (preview.status === "error") {
    return NextResponse.json({ preview }, { status: 500 });
  }
  return NextResponse.json({ preview });
}

export async function DELETE(_request: Request, context: Ctx) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  const preview = await stopPreview(id);
  return NextResponse.json({ preview });
}
