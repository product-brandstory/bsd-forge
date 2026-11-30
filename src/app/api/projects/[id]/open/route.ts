import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { z } from "zod";
import { assertInsideWorkspace, toFileUrl } from "@/lib/paths";
import { loadAccessibleProject } from "@/lib/project-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  /** Relative path inside workspace. Empty/omit = open folder. */
  path: z.string().trim().optional().default(""),
});

export async function POST(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  const { project } = access;

  let json: unknown = {};
  try {
    json = await request.json();
  } catch {
    json = {};
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const relative = parsed.data.path;
  const abs = relative
    ? assertInsideWorkspace(project.workspacePath, relative)
    : project.workspacePath;

  try {
    await fs.access(abs);
  } catch {
    return NextResponse.json({ error: "Path not found" }, { status: 404 });
  }

  const fileUrl = toFileUrl(abs);

  // Open with macOS default app (Finder / browser for .html)
  await new Promise<void>((resolve, reject) => {
    const child = spawn("open", [abs], {
      stdio: "ignore",
      detached: true,
    });
    child.on("error", reject);
    child.unref();
    resolve();
  });

  return NextResponse.json({ ok: true, path: abs, fileUrl });
}
