import { NextResponse } from "next/server";
import { cancelChatRun } from "@/lib/chat-runs";
import { loadAccessibleProject } from "@/lib/project-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  const cancelled = await cancelChatRun(id);
  return NextResponse.json({ ok: true, cancelled });
}
