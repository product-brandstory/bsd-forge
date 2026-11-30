import { nanoid } from "nanoid";
import { cancelProjectRun } from "@/lib/agent-pool";
import { runProjectChat } from "@/lib/agent-service";
import type { ForgeChatMode } from "@/lib/chat-modes";
import type {
  ChatFile,
  ChatImage,
  IncomingImage,
  Project,
  StreamEvent,
} from "@/lib/types";

export type ChatRunStatus = "running" | "done" | "error" | "cancelled";

export type ChatRunSnapshot = {
  runId: string;
  projectId: string;
  orgId: string | null;
  status: ChatRunStatus;
  startedAt: number;
  finishedAt: number | null;
  eventCount: number;
  error: string | null;
};

type Listener = (event: StreamEvent) => void;

type ChatRun = {
  runId: string;
  projectId: string;
  orgId: string | null;
  status: ChatRunStatus;
  startedAt: number;
  finishedAt: number | null;
  error: string | null;
  events: StreamEvent[];
  listeners: Set<Listener>;
  /** Resolves when the background agent finishes (any terminal status). */
  done: Promise<void>;
};

declare global {
  // eslint-disable-next-line no-var
  var __forgeChatRuns: Map<string, ChatRun> | undefined;
}

/** Survive Next.js HMR — one active run per project. */
const runs: Map<string, ChatRun> =
  globalThis.__forgeChatRuns ?? new Map<string, ChatRun>();
globalThis.__forgeChatRuns = runs;

function snapshot(run: ChatRun): ChatRunSnapshot {
  return {
    runId: run.runId,
    projectId: run.projectId,
    orgId: run.orgId,
    status: run.status,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    eventCount: run.events.length,
    error: run.error,
  };
}

/**
 * Agent shell calls (no browser cookie) authenticate Studioroom generate
 * with the active run id for this project.
 */
export function resolveChatRunOrg(
  projectId: string,
  runId: string,
): { ok: true; orgId: string | null; runId: string } | { ok: false } {
  const run = runs.get(projectId);
  if (!run || run.status !== "running" || run.runId !== runId) {
    return { ok: false };
  }
  return { ok: true, orgId: run.orgId, runId: run.runId };
}

/** Push a live event into an active run (e.g. Studioroom image ready). */
export function pushChatRunEvent(
  projectId: string,
  runId: string,
  event: StreamEvent,
): boolean {
  const run = runs.get(projectId);
  if (!run || run.status !== "running" || run.runId !== runId) {
    return false;
  }
  emit(run, event);
  return true;
}

function emit(run: ChatRun, event: StreamEvent) {
  run.events.push(event);
  for (const listener of run.listeners) {
    try {
      listener(event);
    } catch {
      // ignore broken subscriber
    }
  }
}

function finish(run: ChatRun, status: ChatRunStatus, error: string | null = null) {
  if (run.status !== "running") return;
  run.status = status;
  run.error = error;
  run.finishedAt = Date.now();
}

export function getActiveChatRun(projectId: string): ChatRunSnapshot | null {
  const run = runs.get(projectId);
  if (!run || run.status !== "running") return null;
  return snapshot(run);
}

export function getChatRun(projectId: string): ChatRunSnapshot | null {
  const run = runs.get(projectId);
  return run ? snapshot(run) : null;
}

/**
 * Subscribe to a run. Replays buffered events, then live ones.
 * Returns unsubscribe. Does not cancel the agent.
 */
export function subscribeChatRun(
  projectId: string,
  listener: Listener,
): { unsubscribe: () => void; run: ChatRunSnapshot } | null {
  const run = runs.get(projectId);
  if (!run) return null;

  for (const event of run.events) {
    try {
      listener(event);
    } catch {
      // ignore
    }
  }

  run.listeners.add(listener);
  return {
    run: snapshot(run),
    unsubscribe: () => {
      run.listeners.delete(listener);
    },
  };
}

export async function waitForChatRun(projectId: string): Promise<ChatRunSnapshot | null> {
  const run = runs.get(projectId);
  if (!run) return null;
  await run.done;
  return snapshot(run);
}

/**
 * User-initiated stop only. Closing the browser must NOT call this.
 */
export async function cancelChatRun(projectId: string): Promise<boolean> {
  const run = runs.get(projectId);
  const runId = run?.runId;
  const sdkCancelled = await cancelProjectRun(projectId);
  const still = runId ? runs.get(projectId) : null;
  if (still && still.runId === runId && still.status === "running") {
    emit(still, {
      type: "error",
      message: "Stopped by you",
      recoverable: true,
    });
    emit(still, { type: "done", projectId });
    finish(still, "cancelled");
  }
  return sdkCancelled || Boolean(run);
}

export type StartChatRunInput = {
  project: Project;
  prompt: string;
  images: IncomingImage[];
  savedImages: ChatImage[];
  savedFiles: ChatFile[];
  displayMessage: string;
  mode: ForgeChatMode;
  modelId: string;
  orgId?: string | null;
};

/**
 * Start a durable background agent run. Survives SSE disconnect / tab close.
 * If a run is already active for this project, cancels it first (new prompt wins).
 */
export async function startChatRun(
  input: StartChatRunInput,
): Promise<ChatRunSnapshot> {
  const existing = runs.get(input.project.id);
  if (existing?.status === "running") {
    await cancelChatRun(input.project.id);
  }

  const runId = nanoid(12);
  let resolveDone!: () => void;
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });

  const run: ChatRun = {
    runId,
    projectId: input.project.id,
    orgId: input.orgId ?? input.project.orgId ?? null,
    status: "running",
    startedAt: Date.now(),
    finishedAt: null,
    error: null,
    events: [],
    listeners: new Set(),
    done,
  };
  runs.set(input.project.id, run);

  emit(run, { type: "status", status: "queued" });

  // Detached from the HTTP request — must not be awaited by the route handler
  // in a way that ties lifetime to the client connection.
  void (async () => {
    try {
      emit(run, { type: "status", status: "working…" });
      await runProjectChat(
        input.project,
        input.prompt,
        (event) => {
          // Ignore late events after explicit cancel / superseded run
          const current = runs.get(input.project.id);
          if (!current || current.runId !== runId || current.status !== "running") {
            return;
          }
          emit(current, event);
          if (event.type === "done") {
            finish(current, "done");
          }
          if (event.type === "error" && !event.recoverable) {
            current.error = event.message;
          }
        },
        {
          images: input.images,
          savedImages: input.savedImages,
          savedFiles: input.savedFiles,
          displayMessage: input.displayMessage,
          mode: input.mode,
          modelId: input.modelId,
          forgeRunId: runId,
        },
      );
      const current = runs.get(input.project.id);
      if (current?.runId === runId && current.status === "running") {
        finish(current, "done");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Chat failed";
      const current = runs.get(input.project.id);
      if (current?.runId === runId && current.status === "running") {
        emit(current, { type: "error", message, recoverable: true });
        emit(current, { type: "done", projectId: input.project.id });
        finish(current, "error", message);
      }
    } finally {
      resolveDone();
      // Keep finished run briefly so reconnect can replay, then drop.
      setTimeout(() => {
        const current = runs.get(input.project.id);
        if (current?.runId === runId && current.status !== "running") {
          runs.delete(input.project.id);
        }
      }, 5 * 60 * 1000);
    }
  })();

  return snapshot(run);
}
