import fs from "node:fs/promises";
import path from "node:path";
import { assertInsideWorkspace } from "@/lib/paths";
import type { FileNode } from "@/lib/types";

const SKIP = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  ".turbo",
  ".cache",
]);

export async function buildFileTree(
  workspace: string,
  relative = "",
  depth = 0,
): Promise<FileNode[]> {
  if (depth > 6) return [];

  const abs = relative
    ? assertInsideWorkspace(workspace, relative)
    : path.resolve(workspace);

  let entries;
  try {
    entries = await fs.readdir(abs, { withFileTypes: true });
  } catch {
    return [];
  }

  const nodes: FileNode[] = [];

  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (SKIP.has(entry.name) || entry.name.startsWith(".")) continue;

    const childRel = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      nodes.push({
        name: entry.name,
        path: childRel,
        type: "dir",
        children: await buildFileTree(workspace, childRel, depth + 1),
      });
    } else if (entry.isFile()) {
      nodes.push({
        name: entry.name,
        path: childRel,
        type: "file",
      });
    }
  }

  return nodes;
}

export async function readWorkspaceFile(workspace: string, relative: string) {
  const abs = assertInsideWorkspace(workspace, relative);
  const stat = await fs.stat(abs);
  if (!stat.isFile()) throw new Error("Not a file");
  return fs.readFile(abs, "utf8");
}
