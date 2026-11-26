import type { IncomingImage } from "@/lib/types";
import { toSdkImages } from "@/lib/chat-images";
import { defaultModelId } from "@/lib/models";

type PooledAgent = {
  agentId: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  agent: any;
  cwd: string;
  lastUsedAt: number;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRun = any;

const pool = new Map<string, PooledAgent>();
const activeRuns = new Map<string, AnyRun>();
/** Serialize sends per project so two chats never collide on the same agent. */
const sendLocks = new Map<string, Promise<unknown>>();

function forgeModel(modelId?: string) {
  return { id: modelId?.trim() || defaultModelId() };
}

async function withProjectSendLock<T>(
  projectKey: string,
  fn: () => Promise<T>,
): Promise<T> {
  const prev = sendLocks.get(projectKey) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const pending = prev.catch(() => undefined).then(() => gate);
  sendLocks.set(projectKey, pending);
  await prev.catch(() => undefined);
  try {
    return await fn();
  } finally {
    release();
    if (sendLocks.get(projectKey) === pending) {
      sendLocks.delete(projectKey);
    }
  }
}

function isBusyError(err: unknown) {
  const message = err instanceof Error ? err.message : String(err ?? "");
  const name = err instanceof Error ? err.name : "";
  return (
    name === "AgentBusyError" ||
    /already has active run/i.test(message) ||
    /active run/i.test(message)
  );
}

async function cancelSdkActiveRuns(agentId: string) {
  // Best-effort: local SDK stores may expose listRuns differently across versions.
  try {
    const { Agent } = await import("@cursor/sdk");
    const listed = await (
      Agent.listRuns as (
        id: string,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        opts?: any,
      ) => Promise<{ items?: AnyRun[] }>
    )(agentId, { apiKey: process.env.CURSOR_API_KEY! });

    for (const run of listed.items ?? []) {
      const status = String(run?.status ?? "").toLowerCase();
      if (status !== "running" && status !== "queued") continue;
      try {
        await (
          Agent.cancelRun as (
            runId: string,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            opts?: any,
          ) => Promise<void>
        )(run.id, {
          apiKey: process.env.CURSOR_API_KEY!,
          agentId,
        });
      } catch {
        try {
          await run.cancel?.();
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore — hard agent reset handles residual busy state
  }
}

export async function evictProjectAgent(projectKey: string) {
  await cancelProjectRun(projectKey);
  const existing = pool.get(projectKey);
  if (!existing) return;
  try {
    await cancelSdkActiveRuns(existing.agentId);
  } catch {
    // ignore
  }
  try {
    existing.agent.close?.();
  } catch {
    // ignore
  }
  pool.delete(projectKey);
}

/**
 * Keep one live Cursor agent per project so follow-ups feel interactive.
 */
export async function getProjectAgent(options: {
  projectKey: string;
  cwd: string;
  storedAgentId: string | null;
  forceNew?: boolean;
  modelId?: string;
}): Promise<{ agent: PooledAgent["agent"]; agentId: string; created: boolean }> {
  if (options.forceNew) {
    await evictProjectAgent(options.projectKey);
  }

  const existing = pool.get(options.projectKey);
  if (existing && existing.cwd === options.cwd && !options.forceNew) {
    existing.lastUsedAt = Date.now();
    return { agent: existing.agent, agentId: existing.agentId, created: false };
  }

  if (existing) {
    await evictProjectAgent(options.projectKey);
  }

  const { Agent } = await import("@cursor/sdk");
  const model = forgeModel(options.modelId);
  const apiKey = process.env.CURSOR_API_KEY!;

  let agent;
  let created = false;

  // Prefer resume for conversation continuity, unless forceNew
  if (options.storedAgentId && !options.forceNew) {
    try {
      agent = await Agent.resume(options.storedAgentId, {
        apiKey,
        model,
        local: { cwd: options.cwd },
      });
      // Clear any orphaned run left from a crashed previous process
      await cancelSdkActiveRuns(agent.agentId);
    } catch {
      agent = await Agent.create({
        apiKey,
        model,
        local: { cwd: options.cwd },
      });
      created = true;
    }
  } else {
    agent = await Agent.create({
      apiKey,
      model,
      local: { cwd: options.cwd },
    });
    created = true;
  }

  const entry: PooledAgent = {
    agentId: agent.agentId,
    agent,
    cwd: options.cwd,
    lastUsedAt: Date.now(),
  };
  pool.set(options.projectKey, entry);
  return { agent, agentId: entry.agentId, created };
}

export async function cancelProjectRun(projectKey: string) {
  const run = activeRuns.get(projectKey);
  const pooled = pool.get(projectKey);
  let cancelled = false;

  if (run) {
    try {
      if (typeof run.supports === "function" && run.supports("cancel")) {
        await run.cancel();
        cancelled = true;
      } else if (typeof run.cancel === "function") {
        await run.cancel();
        cancelled = true;
      }
    } catch {
      // ignore
    }
    activeRuns.delete(projectKey);
  }

  if (pooled?.agentId) {
    try {
      await cancelSdkActiveRuns(pooled.agentId);
      cancelled = true;
    } catch {
      // ignore
    }
  }

  return cancelled;
}

export async function sendOnAgent(options: {
  projectKey: string;
  agent: PooledAgent["agent"];
  text: string;
  images?: IncomingImage[];
  cwd: string;
  modelId?: string;
  /** SDK agent | plan */
  mode?: "agent" | "plan";
  onAgentReplaced?: (agentId: string) => void | Promise<void>;
}) {
  return withProjectSendLock(options.projectKey, async () => {
    await cancelProjectRun(options.projectKey);

    const model = forgeModel(options.modelId);
    const payload =
      options.images && options.images.length
        ? { text: options.text, images: toSdkImages(options.images) }
        : options.text;

    const trySend = async (agent: PooledAgent["agent"]) => {
      const run = await agent.send(payload, {
        model,
        ...(options.mode ? { mode: options.mode } : {}),
      });
      activeRuns.set(options.projectKey, run);
      return run;
    };

    // Always clear leftover SDK runs on this agent before send
    try {
      await cancelSdkActiveRuns(options.agent.agentId);
    } catch {
      // ignore
    }

    try {
      return await trySend(options.agent);
    } catch (err) {
      if (!isBusyError(err)) throw err;

      // Stuck run from a previous hang — hard reset + one retry
      await cancelProjectRun(options.projectKey);
      await cancelSdkActiveRuns(options.agent.agentId);
      await new Promise((r) => setTimeout(r, 500));

      try {
        return await trySend(options.agent);
      } catch (err2) {
        if (!isBusyError(err2)) throw err2;

        const fresh = await getProjectAgent({
          projectKey: options.projectKey,
          cwd: options.cwd,
          storedAgentId: null,
          forceNew: true,
        });
        await options.onAgentReplaced?.(fresh.agentId);
        return await trySend(fresh.agent);
      }
    }
  });
}

export function clearActiveRun(projectKey: string) {
  activeRuns.delete(projectKey);
}
