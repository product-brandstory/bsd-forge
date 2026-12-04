import { z } from "zod";
import {
  getActiveChatRun,
  startChatRun,
  subscribeChatRun,
  waitForChatRun,
} from "@/lib/chat-runs";
import {
  attachmentPromptLines,
  persistChatFiles,
  validateIncomingFiles,
} from "@/lib/chat-files";
import {
  persistChatImages,
  validateIncomingImages,
} from "@/lib/chat-images";
import { readWorkspaceImageAsIncoming } from "@/lib/chat-attachments";
import { assertCanRunAgent, spendAgentCredit } from "@/lib/accounts";
import {
  DEFAULT_CHAT_MODE,
  effectiveChatMode,
  normalizeForgeChatMode,
} from "@/lib/chat-modes";
import { defaultModelId, modelCreditCost } from "@/lib/models";
import { loadAccessibleProject } from "@/lib/project-access";
import type { ChatFile, ChatImage, StreamEvent } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

const imageSchema = z.object({
  name: z.string().optional().default("image"),
  mimeType: z.string().optional().default("image/png"),
  data: z.string().min(1),
  width: z.number().optional(),
  height: z.number().optional(),
});

const fileSchema = z.object({
  name: z.string().optional().default("file"),
  mimeType: z.string().optional().default("application/octet-stream"),
  data: z.string().min(1),
});

/** Already uploaded via POST /attachments — path refs only (no base64). */
const uploadedRefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  mimeType: z.string().min(1),
  path: z.string().min(1),
  kind: z.enum(["image", "file"]).optional(),
  size: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
});

const bodySchema = z.object({
  message: z.union([z.string(), z.null(), z.undefined()]).transform((v) =>
    typeof v === "string" ? v : "",
  ),
  images: z.array(imageSchema).optional().default([]),
  files: z.array(fileSchema).optional().default([]),
  uploaded: z.array(uploadedRefSchema).optional().default([]),
  mode: z
    .string()
    .optional()
    .transform((v) =>
      v == null || v === "" ? DEFAULT_CHAT_MODE : normalizeForgeChatMode(v),
    ),
  modelId: z
    .string()
    .optional()
    .transform((v) => {
      const id = typeof v === "string" ? v.trim() : "";
      return id || defaultModelId();
    }),
});

function sseResponse(projectId: string, startedFresh: boolean) {
  const encoder = new TextEncoder();
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let unsubscribe: (() => void) | null = null;
  let closed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: StreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
          );
        } catch {
          closed = true;
        }
      };

      const sub = subscribeChatRun(projectId, send);
      if (!sub) {
        send({
          type: "error",
          message: "No active agent run",
          recoverable: true,
        });
        try {
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        } catch {
          // ignore
        }
        return;
      }

      unsubscribe = sub.unsubscribe;

      if (startedFresh) {
        send({ type: "status", status: "working…" });
      } else {
        send({ type: "status", status: "reconnected" });
      }

      heartbeat = setInterval(() => {
        send({ type: "heartbeat", t: Date.now() });
      }, 12000);

      try {
        await waitForChatRun(projectId);
      } finally {
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = null;
        unsubscribe?.();
        unsubscribe = null;
        if (!closed) {
          try {
            controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            controller.close();
          } catch {
            // ignore
          }
        }
        closed = true;
      }
    },
    cancel() {
      // Client left (tab close / navigation). Do NOT cancel the agent —
      // the background run keeps going; reply is persisted when finished.
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = null;
      unsubscribe?.();
      unsubscribe = null;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

/** Resume / attach to an in-flight agent run after reload or reconnect. */
export async function GET(_request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return new Response(JSON.stringify({ error: access.error }), {
      status: access.status,
      headers: { "Content-Type": "application/json" },
    });
  }

  const active = getActiveChatRun(id);
  if (!active) {
    return new Response(JSON.stringify({ active: false }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const url = new URL(_request.url);
  if (url.searchParams.get("stream") === "1") {
    return sseResponse(id, false);
  }

  return new Response(JSON.stringify({ active: true, run: active }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

export async function POST(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return new Response(JSON.stringify({ error: access.error }), {
      status: access.status,
      headers: { "Content-Type": "application/json" },
    });
  }
  const { project, session } = access;
  const orgId =
    session.user?.orgId && session.user.orgId !== "legacy"
      ? session.user.orgId
      : null;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({
        error: "Invalid chat payload",
        details: parsed.error.issues.map((i) => i.message),
      }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  const message = parsed.data.message;
  let images;
  let files;
  try {
    images = validateIncomingImages(parsed.data.images);
    files = validateIncomingFiles(parsed.data.files);
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Invalid attachments",
      }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  const uploadedImages: ChatImage[] = [];
  const uploadedFiles: ChatFile[] = [];
  for (const ref of parsed.data.uploaded) {
    const kind =
      ref.kind ||
      (ref.mimeType.toLowerCase().startsWith("image/") ? "image" : "file");
    if (kind === "image") {
      uploadedImages.push({
        id: ref.id,
        name: ref.name,
        mimeType: ref.mimeType,
        path: ref.path,
        width: ref.width,
        height: ref.height,
      });
    } else {
      uploadedFiles.push({
        id: ref.id,
        name: ref.name,
        mimeType: ref.mimeType,
        path: ref.path,
        size: ref.size,
      });
    }
  }

  if (
    !message &&
    images.length === 0 &&
    files.length === 0 &&
    uploadedImages.length === 0 &&
    uploadedFiles.length === 0
  ) {
    return new Response(
      JSON.stringify({ error: "Type a message or attach a file" }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  const displayMessage =
    message ||
    (files.length || uploadedFiles.length
      ? "Please review the attached file(s) and help with what I need."
      : "Please look at the attached image(s) and help with what you see.");

  let savedImages: ChatImage[];
  let savedFiles: ChatFile[];
  try {
    savedImages = [
      ...(await persistChatImages(project.workspacePath, images)),
      ...uploadedImages,
    ];
    savedFiles = [
      ...(await persistChatFiles(project.workspacePath, files)),
      ...uploadedFiles,
    ];
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Could not save attachments",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  // Vision: load uploaded images from disk into SDK payloads (chat JSON stays small).
  const visionImages = [...images];
  for (const img of uploadedImages) {
    const loaded = await readWorkspaceImageAsIncoming(
      project.workspacePath,
      img,
    );
    if (loaded) visionImages.push(loaded);
  }

  const creditCost = modelCreditCost(parsed.data.modelId);

  let credits:
    | { agentCredits: number; imageCredits: number }
    | null = null;

  if (orgId) {
    const check = await assertCanRunAgent(orgId, creditCost);
    if (!check.ok) {
      return new Response(
        JSON.stringify({ error: check.error, code: check.code }),
        {
          status: check.code === "limit" ? 402 : 403,
          headers: { "Content-Type": "application/json" },
        },
      );
    }
    const spent = await spendAgentCredit(orgId, creditCost);
    if (!spent.ok) {
      return new Response(
        JSON.stringify({ error: spent.error, code: spent.code }),
        {
          status: spent.code === "limit" ? 402 : 403,
          headers: { "Content-Type": "application/json" },
        },
      );
    }
    credits = {
      agentCredits: spent.agentCredits,
      imageCredits: spent.imageCredits,
    };
  }

  const fileHint = attachmentPromptLines(savedFiles);
  const prompt = fileHint
    ? `${displayMessage}\n\n${fileHint}`
    : displayMessage;

  const run = await startChatRun({
    project,
    prompt,
    images: visionImages,
    savedImages,
    savedFiles,
    displayMessage,
    mode: effectiveChatMode(parsed.data.mode, displayMessage),
    modelId: parsed.data.modelId,
    orgId,
  });

  const response = sseResponse(id, true);
  response.headers.set("X-Forge-Run-Id", run.runId);
  const expose = ["X-Forge-Run-Id"];
  if (credits) {
    response.headers.set(
      "X-Forge-Agent-Credits",
      String(credits.agentCredits),
    );
    response.headers.set(
      "X-Forge-Image-Credits",
      String(credits.imageCredits),
    );
    expose.push("X-Forge-Agent-Credits", "X-Forge-Image-Credits");
  }
  response.headers.set("Access-Control-Expose-Headers", expose.join(", "));
  return response;
}
