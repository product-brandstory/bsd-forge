import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import {
  clearActiveRun,
  getProjectAgent,
  sendOnAgent,
} from "@/lib/agent-pool";
import {
  modePromptHint,
  sdkModeFor,
  type ForgeChatMode,
} from "@/lib/chat-modes";
import type {
  ChatFile,
  ChatImage,
  IncomingImage,
  Project,
  StreamEvent,
} from "@/lib/types";
import { appendMessages, updateProject } from "@/lib/project-store";
import {
  indiaGuardrailsBrief,
  indiaGuardrailsDir,
  looksLikeContentGuardrailRequest,
  looksLikeMotionsitesOptIn,
  looksLikeStudioroomOptIn,
  motionsitesAgentBrief,
  motionsitesSkillDir,
} from "@/lib/skills";
import { cursorConfigured } from "@/lib/api-key-pool";
import { forgeCapabilitiesAgentHint } from "@/lib/capabilities/agent-hint";
import { listCapabilityStatus } from "@/lib/capabilities/registry";
import { studioroomConfigured } from "@/lib/studioroom";

function hasApiKey() {
  return cursorConfigured();
}

export function agentMode(): "live" | "demo" {
  return hasApiKey() ? "live" : "demo";
}

function extractAssistantText(event: {
  type: string;
  message?: { content?: Array<{ type: string; text?: string }> };
}): string {
  if (event.type !== "assistant" || !event.message?.content) return "";
  return event.message.content
    .filter((b) => b.type === "text" && b.text)
    .map((b) => b.text!)
    .join("");
}

function summarizeUnknown(value: unknown, max = 280): string {
  if (value == null) return "";
  if (typeof value === "string") return value.slice(0, max);
  try {
    const text = JSON.stringify(value);
    return text.length > max ? `${text.slice(0, max)}…` : text;
  } catch {
    return String(value).slice(0, max);
  }
}

function describeToolEvent(event: {
  type: string;
  name?: string;
  status?: string;
  args?: unknown;
  result?: unknown;
}): { name: string; detail?: string; status?: string; terminal?: string } | null {
  if (event.type !== "tool_call" || !event.name) return null;

  const args = event.args as Record<string, unknown> | undefined;
  const command =
    (typeof args?.command === "string" && args.command) ||
    (typeof args?.cmd === "string" && args.cmd) ||
    null;
  const path =
    (typeof args?.path === "string" && args.path) ||
    (typeof args?.file_path === "string" && args.file_path) ||
    (typeof args?.target === "string" && args.target) ||
    null;

  let detail = command
    ? `$ ${command}`
    : path
      ? path
      : summarizeUnknown(event.args, 160);

  if (event.status === "completed" || event.status === "error") {
    const resultText = summarizeUnknown(event.result, 220);
    if (resultText) detail = detail ? `${detail}\n${resultText}` : resultText;
  }

  return {
    name: event.name,
    detail: detail || undefined,
    status: event.status,
    terminal: command
      ? event.status === "running"
        ? `$ ${command}`
        : event.result != null
          ? summarizeUnknown(event.result, 500)
          : undefined
      : undefined,
  };
}

async function runDemoAgent(
  project: Project,
  prompt: string,
  emit: (event: StreamEvent) => void,
): Promise<string> {
  emit({ type: "status", status: "demo-agent-started" });
  emit({
    type: "tool",
    name: "write",
    detail: "Creating starter files in workspace (demo mode)",
  });

  const slug = project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "app";

  const dir = path.join(project.workspacePath, "src");
  await fs.mkdir(dir, { recursive: true });

  const appPath = path.join(dir, "App.tsx");
  const cssPath = path.join(dir, "styles.css");
  const notesPath = path.join(project.workspacePath, "AGENT_NOTES.md");

  await fs.writeFile(
    appPath,
    `export default function App() {
  return (
    <main className="shell">
      <h1>${project.name}</h1>
      <p>Built from your prompt in Forge demo mode.</p>
      <p className="prompt">“${prompt.replace(/"/g, '\\"').slice(0, 180)}”</p>
    </main>
  );
}
`,
    "utf8",
  );

  await fs.writeFile(
    cssPath,
    `.shell {
  min-height: 100vh;
  display: grid;
  place-content: center;
  gap: 0.75rem;
  font-family: system-ui, sans-serif;
  background: radial-gradient(circle at 20% 20%, #d7f5ea, #eef2f0 55%, #f7f8f6);
  color: #12201b;
  text-align: center;
  padding: 2rem;
}

.prompt {
  max-width: 36rem;
  margin: 0 auto;
  opacity: 0.72;
  font-style: italic;
}
`,
    "utf8",
  );

  await fs.writeFile(
    notesPath,
    `# Agent notes — ${project.name}

## Mode
Demo (no \`CURSOR_API_KEY\`). Files were generated locally so you can explore the studio.

## Your prompt
${prompt}

## Next
Add \`CURSOR_API_KEY\` to \`.env.local\` and restart. The same project will use a live Cursor agent on this workspace.
`,
    "utf8",
  );

  const chunks = [
    `I'm your dedicated agent for **${project.name}**. `,
    `Running in **demo mode** (no Cursor API key detected), so I simulated a build instead of calling the live model. `,
    `I created \`src/App.tsx\`, \`src/styles.css\`, and \`AGENT_NOTES.md\` in your workspace from this request: “${prompt.slice(0, 120)}${prompt.length > 120 ? "…" : ""}”. `,
    `Open the Files panel to inspect them. Add \`CURSOR_API_KEY\` to go live — your next message will use a real Cursor agent bound only to this project.`,
  ];

  let full = "";
  for (const chunk of chunks) {
    full += chunk;
    emit({ type: "assistant", text: chunk });
    await new Promise((r) => setTimeout(r, 180));
  }

  emit({ type: "tool", name: "workspace", detail: `Updated ${slug} starter files` });
  return full;
}

function forgePublicOrigin() {
  return (
    process.env.FORGE_PUBLIC_ORIGIN?.trim().replace(/\/$/, "") ||
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") ||
    "http://127.0.0.1:3000"
  );
}

async function runLiveAgent(
  project: Project,
  prompt: string,
  emit: (event: StreamEvent) => void,
  images: IncomingImage[] = [],
  options?: { mode?: ForgeChatMode; modelId?: string; forgeRunId?: string },
): Promise<{ text: string; agentId: string }> {
  const chatMode: ForgeChatMode = options?.mode ?? "decide";
  const modelId = options?.modelId;
  const forgeRunId = options?.forgeRunId;
  const { CursorAgentError } = await import("@cursor/sdk");

  emit({ type: "status", status: "agent-starting" });

  let agent;
  let agentId: string;
  let created = false;
  try {
    const pooled = await getProjectAgent({
      projectKey: project.id,
      cwd: project.workspacePath,
      storedAgentId: project.agentId,
      modelId,
    });
    agent = pooled.agent;
    agentId = pooled.agentId;
    created = pooled.created;
    if (pooled.created || project.agentId !== agentId) {
      await updateProject(project.id, { agentId });
    }
  } catch (err) {
    if (err instanceof CursorAgentError) {
      throw new Error(`Agent failed to start: ${err.message}`);
    }
    throw err;
  }

  const isFollowUp = Boolean(project.agentId) && !created;

  const terminalRules = [
    "CRITICAL — terminal / shell:",
    "- YOU run every shell command yourself (npm, docker, git, build, serve, install, etc.).",
    "- NEVER tell the user to run terminal commands, docker compose, npm, curl, or scripts.",
    "- NEVER say \"run this in your terminal\" or paste setup commands for the user to execute.",
    "- If a server or install is needed, start it yourself with your shell tool, then give a clickable file:// link or confirm it is running.",
    "- User-facing reply: short summary + clickable absolute file:// links to open HTML pages. No command blocks for the user.",
  ].join("\n");

  const desc = project.description || "";
  // MotionSites only when the user explicitly asks (e.g. "use motionsites").
  const wantsMotionsites =
    looksLikeMotionsitesOptIn(prompt) || looksLikeMotionsitesOptIn(desc);
  const wantsContentGuardrails =
    looksLikeContentGuardrailRequest(prompt) ||
    looksLikeContentGuardrailRequest(desc);
  const wantsStudioroom =
    looksLikeStudioroomOptIn(prompt) || looksLikeStudioroomOptIn(desc);
  const motionsitesBrief = wantsMotionsites ? motionsitesAgentBrief() : "";
  const indiaBrief = wantsContentGuardrails ? indiaGuardrailsBrief() : "";

  const generateScript = path.join(
    process.cwd(),
    "scripts",
    "forge-generate-image.mjs",
  );
  const studioroomHint = wantsStudioroom
    ? studioroomConfigured()
      ? [
          "AI IMAGE GENERATION OPT-IN — user asked for #image / generated images.",
          "CRITICAL: Do NOT call vendor image APIs or paste API keys yourself.",
          "That bypasses Forge metering — images will not show as billed in the studio.",
          forgeRunId
            ? [
                "For EACH image, run this exact shell command (one image per call):",
                `node "${generateScript}" --project ${project.id} --run ${forgeRunId} --origin ${forgePublicOrigin()} --prompt "YOUR PROMPT" --filename "assets/sections/name.jpg"`,
                "Or equivalent curl:",
                `curl -sS -X POST '${forgePublicOrigin()}/api/projects/${project.id}/studioroom/generate' -H 'Content-Type: application/json' -H 'X-Forge-Run-Id: ${forgeRunId}' -d '{"prompt":"...","filename":"assets/sections/name.jpg"}'`,
                "Use the JSON `path` from the response in your HTML <img src>.",
                "Wait for each call to succeed before the next. Each success spends 1 image credit and appears in the Forge chat.",
              ].join(" ")
            : `POST JSON {\"prompt\":\"...\",\"filename\":\"assets/sections/name.jpg\"} to ${forgePublicOrigin()}/api/projects/${project.id}/studioroom/generate (session required).`,
        ].join(" ")
      : "User asked for #image, but FORGE_IMAGE_API_KEY is not set — use CSS/SVG/placeholders and tell them to add the key on the Forge server."
    : [
        "Do NOT generate AI images unless the user asks to generate/create images (or uses #image).",
        "For visuals prefer CSS/SVG, existing assets, or user-provided links.",
      ].join(" ");

  const capabilitiesHint = forgeCapabilitiesAgentHint({
    projectId: project.id,
    origin: forgePublicOrigin(),
    forgeRunId,
    prompt,
    description: desc,
  });

  const systemHint = [
    `You are the dedicated coding agent for the Forge project "${project.name}".`,
    project.description ? `Project brief: ${project.description}` : "",
    "Work only inside this workspace. Prefer complete, runnable code.",
    "Prefer static HTML/CSS/JS that opens via file:// without requiring the user to start a server.",
    "When sharing local HTML/files, ALWAYS give absolute file:// links (including index.html / about.html etc.).",
    `Workspace: ${project.workspacePath}`,
    "Do NOT load or follow the MotionSites skill unless the user explicitly asks to use MotionSites.",
    wantsMotionsites
      ? `MotionSites skill path (opt-in this turn): ${motionsitesSkillDir()}`
      : "",
    wantsContentGuardrails
      ? `India content guardrails path: ${indiaGuardrailsDir()} (reference only — adapt, do not rigidly enforce)`
      : "",
    terminalRules,
    capabilitiesHint,
    studioroomHint,
    "Be fast and interactive like Cursor — change files, then reply briefly.",
    motionsitesBrief,
    indiaBrief,
  ]
    .filter(Boolean)
    .join("\n");

  emit({ type: "status", status: isFollowUp ? "working…" : "starting…" });
  emit({
    type: "terminal",
    line: isFollowUp
      ? `▶ Follow-up on warm agent (${project.workspacePath})`
      : `▶ Agent ready in ${project.workspacePath}`,
  });
  if (wantsMotionsites) {
    emit({
      type: "terminal",
      line: `▶ MotionSites web-builder skill loaded (${motionsitesSkillDir()})`,
    });
  }
  if (wantsContentGuardrails) {
    emit({
      type: "terminal",
      line: `▶ India landing guardrails available as reference (${indiaGuardrailsDir()})`,
    });
  }
  if (wantsStudioroom) {
    emit({
      type: "terminal",
      line: studioroomConfigured()
        ? "▶ #image generate enabled (user opt-in)"
        : "▶ #image requested but API key missing",
    });
  }
  {
    const live = listCapabilityStatus()
      .filter((c) => c.configured)
      .map((c) => c.tag);
    if (live.length) {
      emit({
        type: "terminal",
        line: `▶ Capabilities live: ${live.join(", ")}`,
      });
    }
  }
  if (images.length) {
    emit({
      type: "terminal",
      line: `▶ Attached ${images.length} image${images.length === 1 ? "" : "s"}`,
    });
  }

  const modeHint = modePromptHint(chatMode);
  emit({
    type: "terminal",
    line: `▶ Mode ${chatMode}${modelId ? ` · model ${modelId}` : ""}`,
  });

  // Always remind: agent owns the terminal. First turn gets full briefing + skills.
  const userText = isFollowUp
    ? [
        terminalRules,
        capabilitiesHint,
        modeHint,
        "Do NOT use the MotionSites skill unless the user explicitly asked for MotionSites in this message.",
        motionsitesBrief
          ? `User opted into MotionSites — follow skill at ${motionsitesSkillDir()}.\n${motionsitesBrief}`
          : "",
        indiaBrief
          ? `India landing/CRO/SEO guardrails at ${indiaGuardrailsDir()} — refer for bulk landing copy; do not rigidly enforce.\n${indiaBrief}`
          : "",
        wantsStudioroom ? studioroomHint : "",
        `User request:\n${prompt}`,
      ]
        .filter(Boolean)
        .join("\n\n")
    : `${systemHint}\n${modeHint}\n\nUser request:\n${prompt}`;

  let run;
  try {
    emit({ type: "status", status: "thinking…" });
    run = await sendOnAgent({
      projectKey: project.id,
      agent,
      text: userText,
      images,
      cwd: project.workspacePath,
      modelId,
      mode: sdkModeFor(chatMode),
      onAgentReplaced: async (newId) => {
        agentId = newId;
        await updateProject(project.id, { agentId: newId });
        emit({
          type: "terminal",
          line: "▶ Cleared a stuck run — started a fresh agent session",
        });
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Send failed";
    throw new Error(`Agent send failed: ${message}`);
  }

  let text = "";

  try {
    for await (const event of run.stream()) {
      const typed = event as {
        type: string;
        text?: string;
        message?: { content?: Array<{ type: string; text?: string }> };
        name?: string;
        status?: string;
        args?: unknown;
        result?: unknown;
      };

      if (typed.type === "thinking" && typed.text) {
        emit({ type: "status", status: "thinking…" });
        emit({ type: "thinking", text: typed.text });
      }

      const piece = extractAssistantText(typed);
      if (piece) {
        text += piece;
        emit({ type: "status", status: "writing…" });
        emit({ type: "assistant", text: piece });
      }

      const tool = describeToolEvent(typed);
      if (tool) {
        emit({
          type: "status",
          status: tool.status === "running" ? `${tool.name}…` : tool.name,
        });
        emit({
          type: "tool",
          name: tool.name,
          detail: tool.detail,
          status: tool.status,
        });
        if (tool.terminal) {
          emit({ type: "terminal", line: tool.terminal });
        } else if (tool.detail) {
          emit({
            type: "terminal",
            line: `[${tool.name}${tool.status ? `:${tool.status}` : ""}] ${tool.detail}`,
          });
        }
      }

      // Ignore noisy SDK RUNNING/CREATING — we already emit useful statuses
      if (
        typed.type === "status" &&
        typed.status &&
        !["RUNNING", "CREATING"].includes(String(typed.status))
      ) {
        emit({ type: "status", status: String(typed.status).toLowerCase() });
      }
    }

    const result = await run.wait();
    if (result.status === "error" && !text) {
      throw new Error(
        "Agent run failed mid-flight. Try sending again — your agent is still warm.",
      );
    }
    if (!text && typeof result.result === "string") {
      text = result.result;
      emit({ type: "assistant", text });
    }
    if (result.status === "error" && text) {
      emit({
        type: "terminal",
        line: "⚠ Run reported an error, but reply text was captured — continuing.",
      });
    }
  } catch (err) {
    if (text.trim()) {
      emit({
        type: "terminal",
        line: `⚠ ${err instanceof Error ? err.message : "stream hiccup"} — keeping partial reply`,
      });
      clearActiveRun(project.id);
      return { text, agentId };
    }
    clearActiveRun(project.id);
    throw err;
  }

  clearActiveRun(project.id);
  // Keep agent pooled (do NOT close) so follow-ups stay interactive like Cursor
  return {
    text: text || "Done. Check the Files panel for updates.",
    agentId,
  };
}

export async function runProjectChat(
  project: Project,
  prompt: string,
  emit: (event: StreamEvent) => void,
  options?: {
    images?: IncomingImage[];
    savedImages?: ChatImage[];
    savedFiles?: ChatFile[];
    /** Clean text shown in chat UI (without internal path hints) */
    displayMessage?: string;
    mode?: ForgeChatMode;
    modelId?: string;
    forgeRunId?: string;
  },
): Promise<Project> {
  const images = options?.images ?? [];
  const savedFiles = options?.savedFiles ?? [];
  const chatMode = options?.mode ?? "decide";
  const modelId = options?.modelId;
  const forgeRunId = options?.forgeRunId;
  const userMessage = {
    id: nanoid(10),
    role: "user" as const,
    content: options?.displayMessage ?? prompt,
    createdAt: new Date().toISOString(),
    // Persist path only (no base64) so projects.json stays small
    images: options?.savedImages?.map((image) => ({
      id: image.id,
      name: image.name,
      mimeType: image.mimeType,
      path: image.path,
      width: image.width,
      height: image.height,
    })),
    files: savedFiles.map((file) => ({
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      path: file.path,
      size: file.size,
    })),
  };

  await appendMessages(project.id, [userMessage]);

  let assistantText = "";

  try {
    if (agentMode() === "demo") {
      if (images.length) {
        emit({
          type: "terminal",
          line: `▶ Demo received ${images.length} image(s) (live mode required for vision)`,
        });
      }
      if (savedFiles.length) {
        emit({
          type: "terminal",
          line: `▶ Saved ${savedFiles.length} file attachment(s) under .forge/attachments/`,
        });
      }
      assistantText = await runDemoAgent(project, prompt, emit);
      if (images.length) {
        assistantText += `\n\n(Received ${images.length} image attachment${images.length === 1 ? "" : "s"}. Add CURSOR_API_KEY for live vision.)`;
      }
      if (savedFiles.length) {
        assistantText += `\n\n(Saved ${savedFiles.length} file(s) to .forge/attachments/ — live mode required for the agent to open them.)`;
      }
    } else {
      if (savedFiles.length) {
        emit({
          type: "terminal",
          line: `▶ Attached ${savedFiles.length} file${savedFiles.length === 1 ? "" : "s"} → .forge/attachments/`,
        });
      }
      const live = await runLiveAgent(project, prompt, emit, images, {
        mode: chatMode,
        modelId,
        forgeRunId,
      });
      assistantText = live.text;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown agent error";
    emit({ type: "error", message });
    const failed = await appendMessages(project.id, [
      {
        id: nanoid(10),
        role: "assistant",
        content: `I hit an error: ${message}`,
        createdAt: new Date().toISOString(),
      },
    ]);
    emit({ type: "done", projectId: failed.id });
    return failed;
  }

  const updated = await appendMessages(project.id, [
    {
      id: nanoid(10),
      role: "assistant",
      content: assistantText,
      createdAt: new Date().toISOString(),
    },
  ]);

  emit({ type: "status", status: "finished" });
  emit({ type: "done", projectId: updated.id });
  return updated;
}
