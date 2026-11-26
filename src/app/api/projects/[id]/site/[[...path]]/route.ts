import fs from "node:fs/promises";
import path from "node:path";
import { findHomepageRelative } from "@/lib/homepage";
import { assertInsideWorkspace } from "@/lib/paths";
import { getProject } from "@/lib/project-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; path?: string[] }> };

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

export async function GET(_request: Request, context: Ctx) {
  const { id, path: parts } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return new Response("Not found", { status: 404 });
  }

  let relative = (parts ?? []).join("/");
  if (!relative || relative.endsWith("/") || relative === "index.html") {
    const home = await findHomepageRelative(project.workspacePath);
    if (!relative || relative.endsWith("/")) {
      relative = home || "index.html";
    } else if (relative === "index.html" && home && home !== "index.html") {
      // Root index missing — fall back to site/public/etc.
      const rootIndex = path.join(project.workspacePath, "index.html");
      const exists = await fs.access(rootIndex).then(() => true).catch(() => false);
      if (!exists) relative = home;
    }
  }

  // Block escaping into .forge secrets by normal assert; also deny dot-dot
  if (relative.includes("..")) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    let abs = assertInsideWorkspace(project.workspacePath, relative);
    let stat = await fs.stat(abs).catch(() => null);

    if (stat?.isDirectory()) {
      relative = path.join(relative, "index.html");
      abs = assertInsideWorkspace(project.workspacePath, relative);
      stat = await fs.stat(abs);
    }

    if (!stat?.isFile()) {
      return new Response("Not found", { status: 404 });
    }

    const data = await fs.readFile(abs);
    const ext = path.extname(abs).toLowerCase();
    return new Response(data, {
      headers: {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
