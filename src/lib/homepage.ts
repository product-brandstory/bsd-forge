import fs from "node:fs/promises";
import path from "node:path";
import { fileUrlForWorkspaceFile } from "@/lib/paths";
import type { FileNode } from "@/lib/types";

/** Common places agents put the main HTML page. */
const CANDIDATES = [
  "index.html",
  "site/index.html",
  "public/index.html",
  "dist/index.html",
  "out/index.html",
  "www/index.html",
];

export type WorkspacePageLink = {
  path: string;
  fileUrl: string;
  label: string;
};

export async function findHomepageRelative(
  workspacePath: string,
): Promise<string | null> {
  for (const rel of CANDIDATES) {
    try {
      await fs.access(path.join(workspacePath, rel));
      return rel;
    } catch {
      // try next
    }
  }
  return null;
}

function collectHtmlPaths(nodes: FileNode[], out: string[] = []) {
  for (const node of nodes) {
    if (node.type === "file" && /\.html?$/i.test(node.name)) {
      out.push(node.path);
    }
    if (node.children?.length) collectHtmlPaths(node.children, out);
  }
  return out;
}

function sortHtmlPaths(paths: string[]) {
  return [...paths].sort((a, b) => {
    const aIndex = /(^|\/)index\.html?$/i.test(a) ? 0 : 1;
    const bIndex = /(^|\/)index\.html?$/i.test(b) ? 0 : 1;
    if (aIndex !== bIndex) return aIndex - bIndex;
    return a.localeCompare(b);
  });
}

/** HTML pages from an existing file tree (avoids a second disk walk). */
export function pagesFromTree(
  workspacePath: string,
  tree: FileNode[],
): WorkspacePageLink[] {
  return sortHtmlPaths(collectHtmlPaths(tree)).map((rel) => ({
    path: rel,
    fileUrl: fileUrlForWorkspaceFile(workspacePath, rel),
    label: rel,
  }));
}
