import { NextResponse } from "next/server";
import { revokeMcpApiKey } from "@/lib/mcp/keys";
import { requireSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, ctx: Ctx) {
  const gated = await requireSession();
  if (!gated.ok) {
    return NextResponse.json({ error: gated.error }, { status: gated.status });
  }
  const userId = gated.session.user?.id;
  if (!userId || userId === "legacy") {
    return NextResponse.json(
      { error: "Sign in with an account to revoke MCP keys" },
      { status: 401 },
    );
  }

  const { id } = await ctx.params;
  if (!id?.trim()) {
    return NextResponse.json({ error: "Missing key id" }, { status: 400 });
  }

  try {
    await revokeMcpApiKey(userId, id.trim());
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not revoke key" },
      { status: 404 },
    );
  }
}
