import { NextResponse } from "next/server";
import { z } from "zod";
import { createMcpApiKey, listMcpApiKeys } from "@/lib/mcp/keys";
import { MCP_SCOPE_LEGACY } from "@/lib/mcp/scopes";
import { requireSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  scopes: z
    .array(z.enum(["mcp:read", "mcp:write", "mcp:spend"]))
    .optional(),
  expiresInDays: z.number().int().min(0).max(365).optional(),
});

export async function GET() {
  const gated = await requireSession();
  if (!gated.ok) {
    return NextResponse.json({ error: gated.error }, { status: gated.status });
  }
  const userId = gated.session.user?.id;
  if (!userId || userId === "legacy") {
    return NextResponse.json(
      { error: "Sign in with an account to manage MCP keys" },
      { status: 401 },
    );
  }
  const keys = await listMcpApiKeys(userId);
  return NextResponse.json({ keys });
}

export async function POST(request: Request) {
  const gated = await requireSession();
  if (!gated.ok) {
    return NextResponse.json({ error: gated.error }, { status: gated.status });
  }

  const user = gated.session.user;
  const orgId = user?.orgId;
  if (!user || !orgId || user.id === "legacy" || orgId === "legacy") {
    return NextResponse.json(
      { error: "Sign in with an account to create MCP keys" },
      { status: 401 },
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  try {
    const { key, secret } = await createMcpApiKey(user.id, {
      name: parsed.data.name,
      orgId,
      scopes: parsed.data.scopes?.length
        ? parsed.data.scopes
        : [MCP_SCOPE_LEGACY],
      expiresInDays: parsed.data.expiresInDays,
    });
    return NextResponse.json({ key, secret });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not create key" },
      { status: 400 },
    );
  }
}
