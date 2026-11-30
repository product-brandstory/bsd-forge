import path from "node:path";
import { NextResponse } from "next/server";
import { buildFileTree, readWorkspaceFile } from "@/lib/file-tree";
import { findHomepageRelative, pagesFromTree } from "@/lib/homepage";
import { fileUrlForWorkspaceFile } from "@/lib/paths";
import { loadAccessibleProject } from "@/lib/project-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }
  const { project } = access;

  const url = new URL(request.url);
  const filePath = url.searchParams.get("path");
  const workspaceFileUrl = fileUrlForWorkspaceFile(project.workspacePath);

  if (filePath) {
    try {
      const content = await readWorkspaceFile(project.workspacePath, filePath);
      return NextResponse.json({
        path: filePath,
        content,
        absolutePath: path.join(project.workspacePath, filePath),
        fileUrl: fileUrlForWorkspaceFile(project.workspacePath, filePath),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Read failed";
      return NextResponse.json({ error: message }, { status: 400 });
    }
  }

  const tree = await buildFileTree(project.workspacePath);
  const homepagePath = await findHomepageRelative(project.workspacePath);
  const pages = pagesFromTree(project.workspacePath, tree);
  const indexFileUrl = homepagePath
    ? fileUrlForWorkspaceFile(project.workspacePath, homepagePath)
    : pages[0]?.fileUrl ?? null;

  return NextResponse.json({
    tree,
    workspacePath: project.workspacePath,
    workspaceFileUrl,
    indexFileUrl,
    homepagePath: homepagePath ?? pages[0]?.path ?? null,
    pages,
  });
}
