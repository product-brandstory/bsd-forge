import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isHosted } from "@/lib/hosted";

const DATA_ROOT = process.env.FORGE_DATA_DIR
  ? path.resolve(process.env.FORGE_DATA_DIR)
  : path.join(process.cwd(), "data");

/** Default projects root on a server when Desktop path is not set. (Node only) */
export function defaultHostedProjectsDir(cwd = process.cwd()) {
  return path.join(cwd, "data", "forge-projects");
}

/**
 * Project folders root.
 * - Local default: ~/Desktop/Forge
 * - Hosted / FORGE_PROJECTS_DIR: server disk (shareable team studio)
 */
export function projectsRoot() {
  const root = process.env.FORGE_PROJECTS_DIR
    ? path.resolve(process.env.FORGE_PROJECTS_DIR)
    : isHosted()
      ? defaultHostedProjectsDir()
      : path.join(os.homedir(), "Desktop", "Forge");
  ensureDir(root);
  return root;
}

export function dataRoot() {
  ensureDir(DATA_ROOT);
  return DATA_ROOT;
}

export function projectsIndexPath() {
  return path.join(dataRoot(), "projects.json");
}

/**
 * Turn a display name into a safe folder slug.
 * Avoid spaces/parens — local agents + shells break more often on those paths.
 */
export function folderNameFromProject(name: string) {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return cleaned || "untitled-project";
}

/**
 * Create (or reuse unique) project folder on the Desktop Forge root.
 * Example: ~/Desktop/Forge/relgrow  or  /data/forge-projects/forge-ui-2
 */
export function createNamedWorkspace(projectName: string) {
  const root = projectsRoot();
  const base = folderNameFromProject(projectName);
  let dir = path.join(root, base);

  if (!fs.existsSync(dir)) {
    ensureDir(dir);
    return dir;
  }

  for (let i = 2; i < 1000; i++) {
    const candidate = path.join(root, `${base}-${i}`);
    if (!fs.existsSync(candidate)) {
      ensureDir(candidate);
      return candidate;
    }
  }

  throw new Error("Could not allocate a unique project folder on Desktop");
}

export function sanitizeId(id: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new Error("Invalid project id");
  }
  return id;
}

export function assertInsideWorkspace(workspace: string, target: string) {
  const resolvedWorkspace = path.resolve(workspace);
  const resolvedTarget = path.resolve(resolvedWorkspace, target);
  if (
    resolvedTarget !== resolvedWorkspace &&
    !resolvedTarget.startsWith(resolvedWorkspace + path.sep)
  ) {
    throw new Error("Path escapes workspace");
  }
  return resolvedTarget;
}

/** Absolute disk path → file:///… URL (easy to open anytime). */
export function toFileUrl(absolutePath: string) {
  const resolved = path.resolve(absolutePath);
  const parts = resolved.split(path.sep).map((part, index) => {
    if (index === 0 && part === "") return "";
    return encodeURIComponent(part);
  });
  // macOS/Linux absolute paths: /Users/... → file:///Users/...
  return `file://${parts.join("/")}`;
}

export function fileUrlForWorkspaceFile(workspace: string, relative = "") {
  const abs = relative
    ? assertInsideWorkspace(workspace, relative)
    : path.resolve(workspace);
  return toFileUrl(abs);
}

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}
