import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { isHosted } from "@/lib/hosted";
import { getProject } from "@/lib/project-store";

export type PreviewState = {
  projectId: string;
  status: "stopped" | "starting" | "running" | "error";
  port: number | null;
  url: string | null;
  command: string | null;
  logs: string[];
  error: string | null;
  startedAt: string | null;
};

type Runtime = {
  process: ChildProcess | null;
  state: PreviewState;
};

const runtimes = new Map<string, Runtime>();
const MAX_LOGS = 400;

function pushLog(runtime: Runtime, line: string) {
  const cleaned = line.replace(/\r/g, "").trimEnd();
  if (!cleaned) return;
  runtime.state.logs.push(cleaned);
  if (runtime.state.logs.length > MAX_LOGS) {
    runtime.state.logs = runtime.state.logs.slice(-MAX_LOGS);
  }
}

function getOrCreate(projectId: string): Runtime {
  const existing = runtimes.get(projectId);
  if (existing) return existing;
  const runtime: Runtime = {
    process: null,
    state: {
      projectId,
      status: "stopped",
      port: null,
      url: null,
      command: null,
      logs: [],
      error: null,
      startedAt: null,
    },
  };
  runtimes.set(projectId, runtime);
  return runtime;
}

function publicPreviewUrl(projectId: string, port: number | null, internalUrl: string | null) {
  if (!internalUrl || !port) return null;
  // Remote browsers cannot reach the server's 127.0.0.1 — proxy in hosted mode.
  if (isHosted()) {
    return `/api/projects/${projectId}/preview/proxy/`;
  }
  return internalUrl;
}

export function getPreviewState(projectId: string): PreviewState {
  const state = getOrCreate(projectId).state;
  return {
    ...state,
    logs: [...state.logs],
    url: publicPreviewUrl(projectId, state.port, state.url),
  };
}

/** Internal loopback URL for the proxy route. */
export function getPreviewInternal(projectId: string) {
  const state = getOrCreate(projectId).state;
  return {
    status: state.status,
    port: state.port,
    url: state.port ? `http://127.0.0.1:${state.port}` : null,
  };
}

async function portFree(port: number) {
  return new Promise<boolean>((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.listen(port, "127.0.0.1");
  });
}

async function findPort(preferred = 4173) {
  for (let port = preferred; port < preferred + 40; port++) {
    if (await portFree(port)) return port;
  }
  throw new Error("No free port available for preview");
}

async function detectCommand(workspace: string, port: number) {
  const pkgPath = path.join(workspace, "package.json");
  try {
    const raw = await fs.readFile(pkgPath, "utf8");
    const pkg = JSON.parse(raw) as {
      scripts?: Record<string, string>;
    };
    if (pkg.scripts?.dev) {
      return {
        command: "npm",
        args: ["run", "dev", "--", "-l", String(port)],
        display: `npm run dev (port ${port})`,
        needsInstall: true,
      };
    }
    if (pkg.scripts?.start) {
      return {
        command: "npm",
        args: ["start"],
        display: `npm start (port ${port})`,
        needsInstall: true,
      };
    }
  } catch {
    // fall through to static serve
  }

  const hasIndex = await fs
    .access(path.join(workspace, "index.html"))
    .then(() => true)
    .catch(() => false);

  if (hasIndex) {
    return {
      command: "npx",
      args: ["--yes", "serve", ".", "-l", String(port)],
      display: `npx serve . -l ${port}`,
      needsInstall: false,
    };
  }

  throw new Error("No package.json scripts or index.html found to preview");
}

async function runInstall(workspace: string, runtime: Runtime) {
  pushLog(runtime, "$ npm install");
  await new Promise<void>((resolve, reject) => {
    const child = spawn("npm", ["install"], {
      cwd: workspace,
      env: { ...process.env, FORCE_COLOR: "0" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout?.on("data", (buf: Buffer) => {
      String(buf)
        .split("\n")
        .forEach((line) => pushLog(runtime, line));
    });
    child.stderr?.on("data", (buf: Buffer) => {
      String(buf)
        .split("\n")
        .forEach((line) => pushLog(runtime, line));
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`npm install failed with code ${code}`));
    });
  });
}

export async function stopPreview(projectId: string): Promise<PreviewState> {
  const runtime = getOrCreate(projectId);
  if (runtime.process && !runtime.process.killed) {
    runtime.process.kill("SIGTERM");
    pushLog(runtime, "Preview stopped.");
  }
  runtime.process = null;
  runtime.state.status = "stopped";
  runtime.state.url = null;
  runtime.state.port = null;
  runtime.state.command = null;
  runtime.state.error = null;
  return getPreviewState(projectId);
}

export async function startPreview(projectId: string): Promise<PreviewState> {
  const project = await getProject(projectId);
  if (!project) throw new Error("Project not found");

  const runtime = getOrCreate(projectId);
  if (runtime.state.status === "running" && runtime.state.url) {
    return getPreviewState(projectId);
  }
  if (runtime.process && !runtime.process.killed) {
    runtime.process.kill("SIGTERM");
    runtime.process = null;
  }

  runtime.state.status = "starting";
  runtime.state.error = null;
  runtime.state.logs = [];
  runtime.state.startedAt = new Date().toISOString();

  try {
    const port = await findPort(4173);
    const cmd = await detectCommand(project.workspacePath, port);
    runtime.state.port = port;
    runtime.state.command = cmd.display;
    pushLog(runtime, `Workspace: ${project.workspacePath}`);
    pushLog(runtime, `Starting: ${cmd.display}`);

    // For serve-based package.json "dev": "npx serve . -l 4173", passing -- -l PORT may duplicate.
    // Prefer rewriting to a clean serve command when script is serve-like.
    let command = cmd.command;
    let args = cmd.args;
    try {
      const raw = await fs.readFile(
        path.join(project.workspacePath, "package.json"),
        "utf8",
      );
      const pkg = JSON.parse(raw) as { scripts?: Record<string, string> };
      const dev = pkg.scripts?.dev ?? "";
      if (dev.includes("serve")) {
        command = "npx";
        args = ["--yes", "serve", ".", "-l", String(port)];
        runtime.state.command = `npx serve . -l ${port}`;
        pushLog(runtime, `Using static server on ${port}`);
      } else if (cmd.needsInstall) {
        await runInstall(project.workspacePath, runtime);
      }
    } catch {
      if (cmd.needsInstall) {
        await runInstall(project.workspacePath, runtime);
      }
    }

    await new Promise<void>((resolve, reject) => {
      const child = spawn(command, args, {
        cwd: project.workspacePath,
        env: {
          ...process.env,
          PORT: String(port),
          FORCE_COLOR: "0",
          BROWSER: "none",
        },
        stdio: ["ignore", "pipe", "pipe"],
        shell: false,
      });

      runtime.process = child;
      let settled = false;

      const settleOk = () => {
        if (settled) return;
        settled = true;
        runtime.state.status = "running";
        runtime.state.url = `http://127.0.0.1:${port}`;
        pushLog(runtime, `Preview ready at ${runtime.state.url}`);
        resolve();
      };

      const settleErr = (message: string) => {
        if (settled) return;
        settled = true;
        runtime.state.status = "error";
        runtime.state.error = message;
        pushLog(runtime, message);
        reject(new Error(message));
      };

      child.stdout?.on("data", (buf: Buffer) => {
        const text = String(buf);
        text.split("\n").forEach((line) => pushLog(runtime, line));
        if (/Local:|http:\/\/|serving|Accepting connections/i.test(text)) {
          settleOk();
        }
      });
      child.stderr?.on("data", (buf: Buffer) => {
        const text = String(buf);
        text.split("\n").forEach((line) => pushLog(runtime, line));
        if (/Local:|http:\/\/|serving|Accepting connections/i.test(text)) {
          settleOk();
        }
      });
      child.on("error", (err) => settleErr(err.message));
      child.on("close", (code) => {
        runtime.process = null;
        if (!settled) {
          settleErr(`Preview exited early (code ${code})`);
          return;
        }
        if (runtime.state.status === "running") {
          runtime.state.status = "stopped";
          runtime.state.url = null;
          pushLog(runtime, `Preview process exited (code ${code})`);
        }
      });

      // Fallback: if serve is quiet, wait for port to accept
      void (async () => {
        for (let i = 0; i < 40; i++) {
          if (settled) return;
          await new Promise((r) => setTimeout(r, 250));
          const free = await portFree(port);
          if (!free) {
            settleOk();
            return;
          }
        }
        if (!settled) settleErr("Timed out waiting for preview server");
      })();
    });

    return getPreviewState(projectId);
  } catch (err) {
    runtime.state.status = "error";
    runtime.state.error = err instanceof Error ? err.message : "Preview failed";
    pushLog(runtime, runtime.state.error);
    return getPreviewState(projectId);
  }
}
