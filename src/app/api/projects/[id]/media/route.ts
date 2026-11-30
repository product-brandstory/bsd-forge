import fs from "node:fs/promises";
import path from "node:path";
import { assertInsideWorkspace } from "@/lib/paths";
import { loadAccessibleProject } from "@/lib/project-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".json": "application/json",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".md": "text/markdown",
  ".html": "text/html",
  ".zip": "application/zip",
  ".xls": "application/vnd.ms-excel",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export async function GET(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return new Response(access.error, { status: access.status });
  }
  const { project } = access;

  const filePath = new URL(request.url).searchParams.get("path");
  if (!filePath) {
    return new Response("Missing path", { status: 400 });
  }

  // Only serve Forge chat attachments
  if (!filePath.startsWith(".forge/attachments/")) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const abs = assertInsideWorkspace(project.workspacePath, filePath);
    const data = await fs.readFile(abs);
    const ext = path.extname(abs).toLowerCase();
    const mime = MIME[ext] || "application/octet-stream";
    const isImage = mime.startsWith("image/");
    return new Response(data, {
      headers: {
        "Content-Type": mime,
        "Cache-Control": "private, max-age=3600",
        ...(isImage
          ? {}
          : {
              "Content-Disposition": `inline; filename="${path.basename(abs)}"`,
            }),
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
