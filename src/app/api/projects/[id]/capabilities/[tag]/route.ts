import { NextResponse } from "next/server";
import { z } from "zod";
import {
  invokeCapability,
  isCapabilityTag,
  capabilityConfigured,
  CAPABILITIES,
} from "@/lib/capabilities";
import { resolveChatRunOrg } from "@/lib/chat-runs";
import { getProject } from "@/lib/project-store";
import { loadAccessibleProject } from "@/lib/project-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Ctx = { params: Promise<{ id: string; tag: string }> };

const bodySchema = z.object({
  action: z.string().trim().min(1).max(64).optional(),
  input: z.record(z.string(), z.unknown()).optional(),
});

async function authorizeProject(id: string, request: Request) {
  const runId = request.headers.get("x-forge-run-id")?.trim() || "";

  if (runId) {
    const run = resolveChatRunOrg(id, runId);
    if (!run.ok) {
      return {
        ok: false as const,
        status: 401,
        error: "Invalid or expired agent run id",
      };
    }
    const project = await getProject(id);
    if (!project) {
      return { ok: false as const, status: 404, error: "Project not found" };
    }
    return { ok: true as const, project, runId };
  }

  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return {
      ok: false as const,
      status: access.status,
      error: access.error,
    };
  }
  return { ok: true as const, project: access.project, runId: "" };
}

export async function GET(_request: Request, context: Ctx) {
  const { tag: rawTag } = await context.params;
  const tag = rawTag.replace(/^#/, "").toLowerCase();
  if (!isCapabilityTag(tag)) {
    return NextResponse.json({ error: "Unknown capability" }, { status: 404 });
  }
  const def = CAPABILITIES[tag];
  return NextResponse.json({
    tag: `#${tag}`,
    label: def.label,
    description: def.description,
    configured: capabilityConfigured(tag),
    actions: def.actions,
  });
}

export async function POST(request: Request, context: Ctx) {
  const { id, tag: rawTag } = await context.params;
  const tag = rawTag.replace(/^#/, "").toLowerCase();

  if (!isCapabilityTag(tag)) {
    return NextResponse.json({ error: "Unknown capability" }, { status: 404 });
  }

  const auth = await authorizeProject(id, request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!capabilityConfigured(tag)) {
    return NextResponse.json(
      {
        error: `#${tag} is not configured on this Forge server`,
        hint: `Set FORGE_${tag.toUpperCase()}_API_KEY in server env and restart.`,
      },
      { status: 400 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  try {
    const result = await invokeCapability({
      tag,
      action: parsed.data.action,
      input: parsed.data.input,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : `#${tag} request failed`,
      },
      { status: 502 },
    );
  }
}
