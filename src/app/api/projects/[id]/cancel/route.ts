import { NextResponse } from "next/server";
import { cancelChatRun } from "@/lib/chat-runs";
import { getProject } from "@/lib/project-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Ctx) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const cancelled = await cancelChatRun(id);
  return NextResponse.json({ ok: true, cancelled });
}
