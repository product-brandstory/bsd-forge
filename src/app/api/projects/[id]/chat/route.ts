import { z } from "zod";
import { cancelProjectRun } from "@/lib/agent-pool";
import {
  attachmentPromptLines,
  persistChatFiles,
  validateIncomingFiles,
} from "@/lib/chat-files";
import {
  persistChatImages,
  validateIncomingImages,
} from "@/lib/chat-images";
import { isForgeChatMode } from "@/lib/chat-modes";
import { runProjectChat } from "@/lib/agent-service";
import { defaultModelId } from "@/lib/models";
import { getProject } from "@/lib/project-store";
import type { StreamEvent } from "@/lib/types";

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

const bodySchema = z.object({
  message: z.union([z.string(), z.null(), z.undefined()]).transform((v) =>
    typeof v === "string" ? v : "",
  ),
  images: z.array(imageSchema).optional().default([]),
  files: z.array(fileSchema).optional().default([]),
  mode: z
    .string()
    .optional()
    .transform((v) => (isForgeChatMode(v) ? v : "agent")),
  modelId: z
    .string()
    .optional()
    .transform((v) => {
      const id = typeof v === "string" ? v.trim() : "";
      // Pass through exactly what the user selected (including "auto")
      return id || defaultModelId();
    }),
});

export async function POST(request: Request, context: Ctx) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return new Response(JSON.stringify({ error: "Project not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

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

  if (!message && images.length === 0 && files.length === 0) {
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
    (files.length
      ? "Please review the attached file(s) and help with what I need."
      : "Please look at the attached image(s) and help with what you see.");

  let savedImages;
  let savedFiles;
  try {
    savedImages = await persistChatImages(project.workspacePath, images);
    savedFiles = await persistChatFiles(project.workspacePath, files);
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

  const fileHint = attachmentPromptLines(savedFiles);
  const prompt = fileHint
    ? `${displayMessage}\n\n${fileHint}`
    : displayMessage;

  const encoder = new TextEncoder();
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: StreamEvent) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
          );
        } catch {
          // stream already closed
        }
      };

      heartbeat = setInterval(() => {
        send({ type: "heartbeat", t: Date.now() });
      }, 12000);

      try {
        await runProjectChat(project, prompt, send, {
          images,
          savedImages,
          savedFiles,
          displayMessage,
          mode: parsed.data.mode,
          modelId: parsed.data.modelId,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Chat failed";
        send({ type: "error", message, recoverable: true });
        send({ type: "done", projectId: project.id });
      } finally {
        if (heartbeat) clearInterval(heartbeat);
        try {
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        } catch {
          // ignore
        }
      }
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      void cancelProjectRun(id);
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
