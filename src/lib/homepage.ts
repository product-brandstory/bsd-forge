import fs from "node:fs/promises";
import path from "node:path";

/** Common places agents put the main HTML page. */
const CANDIDATES = [
  "index.html",
  "site/index.html",
  "public/index.html",
  "dist/index.html",
  "out/index.html",
  "www/index.html",
];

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
