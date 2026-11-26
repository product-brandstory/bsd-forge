import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { assertInsideWorkspace } from "@/lib/paths";
import { getProject } from "@/lib/project-store";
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
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  if (!studioroomConfigured()) {
    return NextResponse.json(
      { error: "STUDIOROOM_API_KEY not set in .env.local" },
      { status: 400 },
    );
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

    return NextResponse.json({
      ok: true,
      path: relative,
      absolutePath: abs,
      bytes: buf.length,
      mime,
      sourceUrl: generated.url,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Studioroom generate failed",
      },
      { status: 502 },
    );
  }
}
