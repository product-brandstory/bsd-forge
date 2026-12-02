import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCanGenerateImage, spendImageCredit } from "@/lib/accounts";
import { pushChatRunEvent, resolveChatRunOrg } from "@/lib/chat-runs";
import { assertInsideWorkspace } from "@/lib/paths";
import { getProject } from "@/lib/project-store";
import { loadAccessibleProject } from "@/lib/project-access";
import {
  downloadToBuffer,
  extensionForMime,
  generateStudioroomImage,
  studioroomConfigured,
} from "@/lib/studioroom";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  prompt: z.string().trim().min(1).max(4000),
  /** Relative path under workspace, default studioroom/images/<slug>.jpg */
  filename: z.string().trim().optional(),
});

export async function POST(request: Request, context: Ctx) {
  const { id } = await context.params;
  const runId = request.headers.get("x-forge-run-id")?.trim() || "";

  let project;
  let orgId: string | null = null;

  if (runId) {
    const run = resolveChatRunOrg(id, runId);
    if (!run.ok) {
      return NextResponse.json(
        { error: "Invalid or expired agent run id" },
        { status: 401 },
      );
    }
    const loaded = await getProject(id);
    if (!loaded) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    project = loaded;
    orgId = run.orgId && run.orgId !== "legacy" ? run.orgId : null;
  } else {
    const access = await loadAccessibleProject(id);
    if (!access.ok) {
      return NextResponse.json(
        { error: access.error },
        { status: access.status },
      );
    }
    project = access.project;
    const sessionOrg = access.session.user?.orgId;
    orgId =
      sessionOrg && sessionOrg !== "legacy" ? sessionOrg : null;
  }

  if (!studioroomConfigured()) {
    return NextResponse.json(
      { error: "FORGE_IMAGE_API_KEY not set in .env.local" },
      { status: 400 },
    );
  }

  if (orgId) {
    const check = await assertCanGenerateImage(orgId);
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.code === "limit" ? 402 : 403 },
      );
    }
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "prompt is required" }, { status: 400 });
  }

  try {
    const generated = await generateStudioroomImage(parsed.data.prompt);
    const { buf, mime } = await downloadToBuffer(generated.url);
    const ext = extensionForMime(mime);

    const safeName =
      parsed.data.filename?.replace(/[^a-zA-Z0-9._/-]/g, "-") ||
      `studioroom/images/${Date.now()}.${ext}`;

    const relative = safeName.includes("/")
      ? safeName
      : `studioroom/images/${safeName}`;

    const abs = assertInsideWorkspace(project.workspacePath, relative);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, buf);

    let credits:
      | { agentCredits: number; imageCredits: number }
      | null = null;

    if (orgId) {
      const spent = await spendImageCredit(orgId);
      if (!spent.ok) {
        // Image already written — still report failure so agent retries billing path
        return NextResponse.json(
          { error: spent.error, code: spent.code, path: relative },
          { status: spent.code === "limit" ? 402 : 403 },
        );
      }
      credits = {
        agentCredits: spent.agentCredits,
        imageCredits: spent.imageCredits,
      };
    }

    const previewUrl = `/api/projects/${id}/site/${relative
      .split("/")
      .map((p) => encodeURIComponent(p))
      .join("/")}`;

    if (runId) {
      pushChatRunEvent(id, runId, {
        type: "terminal",
        line: `▶ Studioroom saved ${relative}${credits ? ` · ${credits.imageCredits} image credits left` : ""}`,
      });
      pushChatRunEvent(id, runId, {
        type: "image",
        path: relative,
        url: previewUrl,
        prompt: parsed.data.prompt.slice(0, 200),
        imageCredits: credits?.imageCredits,
      });
    }

    const response = NextResponse.json({
      ok: true,
      path: relative,
      absolutePath: abs,
      bytes: buf.length,
      mime,
      sourceUrl: generated.url,
      previewUrl,
      credits,
    });
    if (credits) {
      response.headers.set(
        "X-Forge-Agent-Credits",
        String(credits.agentCredits),
      );
      response.headers.set(
        "X-Forge-Image-Credits",
        String(credits.imageCredits),
      );
      response.headers.set(
        "Access-Control-Expose-Headers",
        "X-Forge-Agent-Credits, X-Forge-Image-Credits",
      );
    }
    return response;
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Studioroom generate failed",
      },
      { status: 502 },
    );
  }
}
