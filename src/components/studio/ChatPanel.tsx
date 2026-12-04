"use client";

import { useEffect, useRef, useState } from "react";
import { FileUrlBar, type PageLink } from "@/components/studio/FileUrlBar";
import {
  DEFAULT_CHAT_MODE,
  FORGE_CHAT_MODES,
  type ForgeChatMode,
  effectiveChatMode,
  normalizeForgeChatMode,
} from "@/lib/chat-modes";
import { formatTime, renderLiteMarkdown } from "@/lib/format";
import type { ChatFile, ChatImage, ChatMessage, Project } from "@/lib/types";

const MODE_STORAGE_KEY = "forge.chat.mode";
const MODEL_STORAGE_KEY = "forge.chat.modelId";

function isImageMime(mimeType: string) {
  return (mimeType || "").toLowerCase().startsWith("image/");
}

export type ChatSendOptions = {
  mode: ForgeChatMode;
  modelId: string;
};

type ModelOption = { id: string; displayName: string; creditCost?: number };

function creditLabel(cost: number) {
  return cost === 1 ? "1 credit" : `${cost} credits`;
}

function IconPaperclip() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className="shrink-0"
    >
      <path
        d="M9.5 8.5v7.2a2.5 2.5 0 0 0 5 0V7.8a4 4 0 0 0-8 0v8.4a5.5 5.5 0 0 0 11 0V9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconChevron() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
      <path
        d="M3 4.5 6 7.5 9 4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ModeGlyph({ mode }: { mode: ForgeChatMode }) {
  const common = {
    width: 14,
    height: 14,
    viewBox: "0 0 16 16",
    fill: "none" as const,
    "aria-hidden": true,
  };
  if (mode === "agent") {
    return (
      <svg {...common}>
        <path
          d="M4.2 8c0-1.7 1.3-3 2.9-3 2.2 0 3.2 3 4.7 3s2.9-1.3 2.9-3-1.3-3-2.9-3c-2.2 0-3.2 3-4.7 3S4.2 6.3 4.2 8s1.3 3 2.9 3c2.2 0 3.2-3 4.7-3s2.9 1.3 2.9 3-1.3 3-2.9 3c-2.2 0-3.2-3-4.7-3S4.2 9.7 4.2 8Z"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (mode === "decide") {
    return (
      <svg {...common}>
        <path
          d="M8 2.5v4.2M8 9.3v4.2M2.5 8h4.2M9.3 8h4.2"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
        <circle cx="8" cy="8" r="2.1" stroke="currentColor" strokeWidth="1.35" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path
        d="M3.5 10.5 3.5 5.2A1.7 1.7 0 0 1 5.2 3.5h5.6A1.7 1.7 0 0 1 12.5 5.2v3.1A1.7 1.7 0 0 1 10.8 10H7L3.5 12.5V10.5Z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function toFileUrl(absolutePath: string) {
  const parts = absolutePath.split("/").map((part, index) => {
    if (index === 0 && part === "") return "";
    return encodeURIComponent(part);
  });
  return `file://${parts.join("/")}`;
}

type ToolEvent = {
  id: string;
  name: string;
  detail?: string;
  imageUrl?: string;
};

export type PendingAttachment = {
  id: string;
  name: string;
  mimeType: string;
  data: string;
  kind: "image" | "file";
  previewUrl?: string;
  width?: number;
  height?: number;
  size?: number;
};

/** @deprecated use PendingAttachment */
export type PendingImage = PendingAttachment;

type Props = {
  project: Project;
  agentMode: "live" | "demo";
  hosted?: boolean;
  /** Local file:// to homepage when known */
  indexFileUrl?: string | null;
  homepagePath?: string | null;
  /** All HTML pages for the page picker dropdown */
  pages?: PageLink[];
  streamingText: string;
  toolEvents: ToolEvent[];
  status: string | null;
  busy: boolean;
  elapsedSec?: number;
  onSend: (
    message: string,
    attachments: PendingAttachment[],
    options: ChatSendOptions,
  ) => Promise<void>;
  onCancel?: () => void;
};

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.replace(/^data:[^;]+;base64,/, ""));
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

/** Images: optional downscale for vision. Other files: raw base64. */
async function fileToPending(file: File): Promise<PendingAttachment> {
  const mimeType = file.type || "application/octet-stream";
  if (!isImageMime(mimeType)) {
    const data = await fileToBase64(file);
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name || "file",
      mimeType,
      data,
      kind: "file",
      size: file.size,
    };
  }

  const previewUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.readAsDataURL(file);
  });

  const bitmap = await createImageBitmap(file).catch(() => null);
  // Keep vision payloads small so Nginx/proxies (often 1–10MB default) don't 413.
  const maxEdge = 1600;
  let width = bitmap?.width;
  let height = bitmap?.height;
  let outMime = mimeType || "image/jpeg";
  let dataUrl = previewUrl;

  if (
    bitmap &&
    (bitmap.width > maxEdge || bitmap.height > maxEdge || file.size > 800_000)
  ) {
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(bitmap, 0, 0, w, h);
      dataUrl = canvas.toDataURL("image/jpeg", 0.78);
      outMime = "image/jpeg";
      width = w;
      height = h;
    }
  }
  bitmap?.close();

  const data = dataUrl.replace(/^data:[^;]+;base64,/, "");

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.name || "image",
    mimeType: outMime,
    data,
    kind: "image",
    previewUrl: dataUrl,
    width,
    height,
    size: file.size,
  };
}

export function ChatPanel({
  project,
  agentMode,
  hosted = false,
  indexFileUrl = null,
  homepagePath = null,
  pages = [],
  streamingText,
  toolEvents,
  status,
  busy,
  elapsedSec = 0,
  onSend,
  onCancel,
}: Props) {
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [chatMode, setChatMode] = useState<ForgeChatMode>(DEFAULT_CHAT_MODE);
  const [modelId, setModelId] = useState("composer-2.5");
  const [models, setModels] = useState<ModelOption[]>([
    { id: "composer-2.5", displayName: "Composer 2.5", creditCost: 1 },
  ]);
  const [prefsHydrated, setPrefsHydrated] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);
  const userPickedModeRef = useRef(false);
  const userPickedModelRef = useRef(false);

  function resolveModelId(
    wanted: string | null | undefined,
    list: ModelOption[],
    fallback?: string,
  ) {
    if (!list.length) return wanted?.trim() || fallback || "composer-2.5";
    const needle = (wanted || "").trim().toLowerCase();
    if (needle) {
      const hit = list.find((m) => m.id.toLowerCase() === needle);
      if (hit) return hit.id;
    }
    if (fallback) {
      const fb = list.find((m) => m.id.toLowerCase() === fallback.toLowerCase());
      if (fb) return fb.id;
    }
    return list[0]!.id;
  }

  useEffect(() => {
    setPrefsHydrated(false);
    userPickedModeRef.current = false;
    userPickedModelRef.current = false;
    try {
      const projectKey = `${MODE_STORAGE_KEY}.${project.id}`;
      const projectMode = localStorage.getItem(projectKey);
      const globalMode = localStorage.getItem(MODE_STORAGE_KEY);
      const userMsgs = project.messages.filter((m) => m.role === "user").length;
      // Prefer this project's last choice. Only default Decide on first open.
      if (projectMode != null) {
        setChatMode(normalizeForgeChatMode(projectMode));
      } else if (userMsgs === 0) {
        setChatMode(DEFAULT_CHAT_MODE);
      } else {
        setChatMode(normalizeForgeChatMode(globalMode));
      }
      const projectModel = localStorage.getItem(
        `${MODEL_STORAGE_KEY}.${project.id}`,
      );
      const storedModel =
        projectModel || localStorage.getItem(MODEL_STORAGE_KEY);
      if (storedModel) setModelId(storedModel);
    } catch {
      setChatMode(DEFAULT_CHAT_MODE);
    }
    setPrefsHydrated(true);
    // Only re-resolve when switching projects — never on every message.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [project.id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/models");
        if (!res.ok) return;
        const data = (await res.json()) as {
          models?: ModelOption[];
          defaultModelId?: string;
        };
        if (cancelled || !data.models?.length) return;
        setModels(data.models);
        setModelId((prev) => {
          // Never override an explicit user pick with the API default.
          if (userPickedModelRef.current) {
            return resolveModelId(prev, data.models!, prev);
          }
          const stored =
            localStorage.getItem(`${MODEL_STORAGE_KEY}.${project.id}`) ||
            localStorage.getItem(MODEL_STORAGE_KEY) ||
            prev;
          return resolveModelId(
            stored,
            data.models!,
            data.defaultModelId || prev,
          );
        });
      } catch {
        // keep fallbacks
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [project.id]);

  useEffect(() => {
    if (!prefsHydrated) return;
    try {
      localStorage.setItem(MODE_STORAGE_KEY, chatMode);
      localStorage.setItem(`${MODE_STORAGE_KEY}.${project.id}`, chatMode);
    } catch {
      // ignore
    }
  }, [chatMode, project.id, prefsHydrated]);

  useEffect(() => {
    if (!prefsHydrated) return;
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, modelId);
      localStorage.setItem(`${MODEL_STORAGE_KEY}.${project.id}`, modelId);
    } catch {
      // ignore
    }
  }, [modelId, project.id, prefsHydrated]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!composerRef.current?.contains(e.target as Node)) {
        setModeOpen(false);
        setModelOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [project.messages, streamingText, toolEvents, status, attachments]);

  const visibleMessages = project.messages.filter((m) => m.role !== "system");
  const system = project.messages.find((m) => m.role === "system");

  async function addFiles(fileList: FileList | File[]) {
    const list = Array.from(fileList);
    if (!list.length) return;
    setAttachError(null);
    try {
      const MAX_FILE = 12 * 1024 * 1024; // 12MB raw file
      for (const file of list) {
        if (file.size > MAX_FILE) {
          throw new Error(
            `${file.name} is too large (${Math.round(file.size / 1024 / 1024)}MB). Max 12MB per file.`,
          );
        }
      }
      const next = await Promise.all(list.map(fileToPending));
      const mergedPreview = [...attachments, ...next];
      const approxBytes = mergedPreview.reduce(
        (sum, a) => sum + Math.ceil((a.data?.length || 0) * 0.75),
        0,
      );
      // Stay under reverse-proxy body limits (leave headroom for JSON)
      if (approxBytes > 40 * 1024 * 1024) {
        throw new Error(
          "Attachments are too large together. Remove some files and try again.",
        );
      }
      setAttachments(mergedPreview);
    } catch (err) {
      setAttachError(err instanceof Error ? err.message : "Could not attach file");
    }
  }

  async function submit(override?: {
    message?: string;
    mode?: ForgeChatMode;
  }) {
    const value = (override?.message ?? draft).trim();
    if ((!value && attachments.length === 0) || busy) return;
    const payload = attachments;
    const selected = override?.mode ?? chatMode;
    const mode = effectiveChatMode(selected, value);
    if (mode !== chatMode) {
      userPickedModeRef.current = true;
      setChatMode(mode);
    }
    setDraft("");
    setAttachments([]);
    setAttachError(null);
    setModeOpen(false);
    setModelOpen(false);
    await onSend(value, payload, { mode, modelId });
  }

  async function proceedWithAgent() {
    if (busy) return;
    userPickedModeRef.current = true;
    setChatMode("agent");
    await submit({
      message: "proceed — implement the agreed plan",
      mode: "agent",
    });
  }

  const selectedMode =
    FORGE_CHAT_MODES.find((m) => m.id === chatMode) ?? FORGE_CHAT_MODES[0]!;
  const selectedModel =
    models.find((m) => m.id === modelId) ??
    models[0] ?? { id: modelId, displayName: modelId };

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
      <header className="shrink-0 border-b border-line/70 px-5 py-4 sm:px-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="display truncate text-[1.55rem] tracking-tight text-ink">
              {project.name}
            </h2>
            <p className="mt-1 truncate text-sm text-ink-soft">
              {project.description || "Dedicated agent for this workspace"}
            </p>
          </div>
          <div
            className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-[0.08em] ${
              agentMode === "live"
                ? "bg-[color-mix(in_oklab,var(--mint)_12%,transparent)] text-mint-deep"
                : "bg-[color-mix(in_oklab,var(--amber)_16%,transparent)] text-amber"
            }`}
            title={
              agentMode === "live"
                ? "Agent is connected and ready"
                : "Demo mode — replies are simulated"
            }
          >
            {agentMode === "live" ? "Live" : "Demo"}
          </div>
        </div>
        <div className="mt-3">
          <FileUrlBar
            projectId={project.id}
            pages={pages}
            fileUrl={
              indexFileUrl ||
              toFileUrl(
                homepagePath
                  ? `${project.workspacePath}/${homepagePath}`
                  : project.workspacePath,
              )
            }
            relativePath={homepagePath || ""}
            compact
            hosted={hosted}
          />
        </div>
      </header>

      <div className="studio-scroll min-h-0 min-w-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto px-5 py-6 sm:px-6">
        {system ? (
          <div className="studio-glass rounded-2xl border-dashed px-4 py-3 text-sm leading-relaxed text-ink-soft">
            {system.content}
          </div>
        ) : null}

        {visibleMessages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            projectId={project.id}
            workspacePath={project.workspacePath}
          />
        ))}

        {busy ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="mono flex items-center gap-2 rounded-full bg-surface-2 px-3 py-1.5 text-[11px] tracking-wide text-ink-soft shadow-sm">
                <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-mint" />
                {status || "working…"}
                {elapsedSec > 0 ? (
                  <span className="opacity-55">{elapsedSec}s</span>
                ) : null}
              </div>
              {onCancel ? (
                <button type="button" className="studio-chip" onClick={onCancel}>
                  Stop
                </button>
              ) : null}
            </div>

            {toolEvents
              .filter((tool) => !tool.imageUrl)
              .map((tool) => (
                <div
                  key={tool.id}
                  className="rounded-xl border border-line/70 bg-surface-2 px-3 py-2 text-sm"
                >
                  <span className="mono text-[11px] text-mint">{tool.name}</span>
                  {tool.detail ? (
                    <span className="ml-2 break-all text-ink-soft">
                      {tool.detail}
                    </span>
                  ) : null}
                </div>
              ))}

            {streamingText ? (
              <div className="studio-glass min-w-0 max-w-full overflow-hidden rounded-2xl rounded-tl-md px-4 py-3.5 text-[15px] leading-7 text-ink sm:max-w-[min(92%,42rem)]">
                <div
                  className="markdown-lite break-words"
                  dangerouslySetInnerHTML={{
                    __html: renderLiteMarkdown(streamingText, {
                      projectId: project.id,
                      workspacePath: project.workspacePath,
                    }),
                  }}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        <div ref={bottomRef} />
      </div>

      <form
        ref={composerRef}
        className="min-w-0 shrink-0 border-t border-line/70 bg-paper/40 px-4 py-4 sm:px-5"
        onSubmit={async (e) => {
          e.preventDefault();
          await submit();
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragOver(false);
        }}
        onDrop={async (e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            await addFiles(e.dataTransfer.files);
          }
        }}
      >
        {attachments.length ? (
          <div className="mb-3 flex flex-wrap gap-2">
            {attachments.map((item) =>
              item.kind === "image" && item.previewUrl ? (
                <div
                  key={item.id}
                  className="group relative h-14 w-14 overflow-hidden rounded-xl border border-line bg-surface"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-mist/90 text-[10px] text-ink opacity-0 transition group-hover:opacity-100"
                    onClick={() =>
                      setAttachments((prev) =>
                        prev.filter((a) => a.id !== item.id),
                      )
                    }
                  >
                    ×
                  </button>
                </div>
              ) : (
                <div
                  key={item.id}
                  className="group relative flex max-w-[220px] items-center gap-2 rounded-xl border border-line bg-surface px-2.5 py-2"
                >
                  <span className="mono grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-[10px] font-semibold uppercase text-ink-soft">
                    {item.name.split(".").pop()?.slice(0, 4) || "file"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink">
                      {item.name}
                    </p>
                    <p className="mono text-[10px] text-ink-soft">
                      {item.size != null ? formatBytes(item.size) : item.mimeType}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    className="ml-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-mist/90 text-[10px] text-ink opacity-70 transition group-hover:opacity-100"
                    onClick={() =>
                      setAttachments((prev) =>
                        prev.filter((a) => a.id !== item.id),
                      )
                    }
                  >
                    ×
                  </button>
                </div>
              ),
            )}
          </div>
        ) : null}

        {attachError ? (
          <p className="mb-2 px-1 text-[11px] text-amber">{attachError}</p>
        ) : null}

        {chatMode === "decide" ? (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/70 bg-surface-2/80 px-3 py-2">
            <p className="min-w-0 text-[12px] leading-snug text-ink-soft">
              <span className="font-semibold text-ink">Decide:</span> answer
              clarifying questions → review the plan → then{" "}
              <span className="font-medium text-ink">select Agent</span> and
              proceed to build.
            </p>
            <button
              type="button"
              className="btn btn-mint shrink-0 px-3 py-1.5 text-xs"
              disabled={busy}
              onClick={() => void proceedWithAgent()}
            >
              Select Agent & proceed
            </button>
          </div>
        ) : null}

        <div
          className={`studio-composer flex flex-col gap-1 p-2 transition ${
            dragOver ? "border-mint bg-[color-mix(in_oklab,var(--mint)_18%,var(--surface))]" : ""
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={async (e) => {
              if (e.target.files?.length) {
                await addFiles(e.target.files);
                e.target.value = "";
              }
            }}
          />
          <textarea
            className="min-h-[52px] max-h-36 w-full resize-y border-0 bg-transparent px-2.5 py-2 text-[15px] leading-6 text-ink outline-none placeholder:text-ink-soft/70"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              chatMode === "decide"
                ? "Describe what you want — Decide asks questions, then you select Agent & proceed…"
                : chatMode === "ask"
                  ? "Ask a question…"
                  : "Message your agent — or type proceed to build the agreed plan…"
            }
            disabled={busy}
            onPaste={async (e) => {
              const items = Array.from(e.clipboardData.items);
              const fileItems = items.filter(
                (item) => item.kind === "file" && item.type,
              );
              if (!fileItems.length) return;
              const files = fileItems
                .map((item) => item.getAsFile())
                .filter((f): f is File => Boolean(f));
              if (!files.length) return;
              e.preventDefault();
              await addFiles(files);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void submit();
              }
            }}
          />

          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 px-1 pb-0.5">
            <button
              type="button"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-soft transition hover:bg-surface-2 hover:text-ink disabled:opacity-40"
              aria-label="Attach files"
              title="Attach files"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <IconPaperclip />
            </button>

            <div className="relative shrink-0">
              <button
                type="button"
                className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-ink transition hover:bg-surface-2"
                aria-haspopup="listbox"
                aria-expanded={modeOpen}
                disabled={busy}
                onClick={() => {
                  setModeOpen((v) => !v);
                  setModelOpen(false);
                }}
              >
                <ModeGlyph mode={chatMode} />
                <span>{selectedMode.label}</span>
                <IconChevron />
              </button>
              {modeOpen ? (
                <div
                  role="listbox"
                  className="absolute bottom-[calc(100%+6px)] left-0 z-30 min-w-[200px] overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-[0_16px_40px_rgba(0,0,0,0.28)]"
                >
                  {FORGE_CHAT_MODES.map((mode) => {
                    const active = mode.id === chatMode;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition ${
                          active
                            ? "bg-surface-2 text-ink"
                            : "text-ink-soft hover:bg-surface-2 hover:text-ink"
                        }`}
                        onClick={() => {
                          userPickedModeRef.current = true;
                          setChatMode(mode.id);
                          setModeOpen(false);
                        }}
                      >
                        <ModeGlyph mode={mode.id} />
                        <span className="flex-1">
                          <span className="block font-medium text-ink">
                            {mode.label}
                          </span>
                          <span className="block text-[11px] text-ink-soft">
                            {mode.description}
                          </span>
                        </span>
                        {active ? (
                          <span className="text-mint" aria-hidden>
                            ✓
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <div className="relative min-w-0 max-w-[min(100%,11rem)] shrink">
              <button
                type="button"
                className="flex h-8 w-full max-w-full items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-ink transition hover:bg-surface-2"
                aria-haspopup="listbox"
                aria-expanded={modelOpen}
                disabled={busy}
                onClick={() => {
                  setModelOpen((v) => !v);
                  setModeOpen(false);
                }}
              >
                <span className="min-w-0 flex-1 truncate">
                  {selectedModel.displayName}
                </span>
                <IconChevron />
              </button>
              {modelOpen ? (
                <div
                  role="listbox"
                  className="absolute bottom-[calc(100%+6px)] left-0 z-30 max-h-64 min-w-[260px] overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-[0_16px_40px_rgba(0,0,0,0.28)]"
                >
                  {models.map((model) => {
                    const active = model.id === modelId;
                    const cost = model.creditCost ?? 1;
                    return (
                      <button
                        key={model.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition ${
                          active
                            ? "bg-surface-2 text-ink"
                            : "text-ink-soft hover:bg-surface-2 hover:text-ink"
                        }`}
                        onClick={() => {
                          userPickedModelRef.current = true;
                          setModelId(model.id);
                          setModelOpen(false);
                        }}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-ink">
                            {model.displayName}
                          </span>
                          <span className="block text-[11px] text-ink-soft">
                            {creditLabel(cost)} / send
                          </span>
                        </span>
                        {active ? (
                          <span className="text-mint" aria-hidden>
                            ✓
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <span
              className="studio-chip shrink-0 whitespace-nowrap px-2 py-1 text-[10px]"
              title="Agent credits charged for this model per send"
            >
              {creditLabel(selectedModel.creditCost ?? 1)}
            </span>

            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {busy ? (
                <button
                  type="button"
                  className="btn btn-ghost px-3 py-1.5 text-sm"
                  onClick={onCancel}
                >
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  className="btn btn-primary px-4 py-1.5 text-sm"
                  disabled={!draft.trim() && attachments.length === 0}
                >
                  Send
                </button>
              )}
            </div>
          </div>
        </div>
        <p className="mt-2.5 px-1 text-[11px] text-ink-soft/80">
          Attach, paste, or drag any file · Enter to send · Shift+Enter for a new line
        </p>
      </form>
    </section>
  );
}

function MessageBubble({
  message,
  projectId,
  workspacePath,
}: {
  message: ChatMessage;
  projectId: string;
  workspacePath: string;
}) {
  const isUser = message.role === "user";
  return (
    <div
      className={`flex min-w-0 ${isUser ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`min-w-0 max-w-full overflow-hidden px-4 py-3 text-[15px] leading-7 sm:max-w-[min(92%,42rem)] ${
          isUser
            ? "msg-user rounded-2xl rounded-br-md bg-mint text-[var(--on-accent)] shadow-[0_10px_28px_color-mix(in_oklab,var(--mint)_28%,transparent)]"
            : "studio-glass rounded-2xl rounded-tl-md text-ink shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
        }`}
      >
        <div className="mb-1.5 flex items-center justify-between gap-4">
          <span
            className={`mono text-[10px] uppercase tracking-[0.14em] ${
              isUser ? "text-[color-mix(in_oklab,var(--on-accent)_70%,transparent)]" : "text-ink-soft"
            }`}
          >
            {isUser ? "You" : "Agent"}
          </span>
          <span
            className={`mono text-[10px] ${
              isUser
                ? "text-[color-mix(in_oklab,var(--on-accent)_55%,transparent)]"
                : "text-ink-soft/70"
            }`}
          >
            {formatTime(message.createdAt)}
          </span>
        </div>

        {message.images?.length || message.files?.length ? (
          <div className="mb-2.5 flex flex-wrap gap-2">
            {message.images?.map((image) => (
              <ChatImageThumb
                key={image.id}
                image={image}
                projectId={projectId}
                onAccent={isUser}
              />
            ))}
            {message.files?.map((file) => (
              <ChatFileChip
                key={file.id}
                file={file}
                projectId={projectId}
                onAccent={isUser}
              />
            ))}
          </div>
        ) : null}

        <div
          className="markdown-lite break-words"
          dangerouslySetInnerHTML={{
            __html: renderLiteMarkdown(message.content, {
              projectId,
              workspacePath,
            }),
          }}
        />
      </div>
    </div>
  );
}

function ChatImageThumb({
  image,
  projectId,
  onAccent,
}: {
  image: ChatImage;
  projectId: string;
  onAccent?: boolean;
}) {
  const src =
    image.previewUrl ||
    (image.path
      ? `/api/projects/${projectId}/media?path=${encodeURIComponent(image.path)}`
      : null);

  if (!src) return null;

  return (
    <a
      href={src}
      target="_blank"
      rel="noreferrer"
      className={`block overflow-hidden rounded-xl border ${
        onAccent ? "border-black/20" : "border-line"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={image.name}
        className="h-24 w-auto max-w-[180px] object-cover"
      />
    </a>
  );
}

function ChatFileChip({
  file,
  projectId,
  onAccent,
}: {
  file: ChatFile;
  projectId: string;
  onAccent?: boolean;
}) {
  const href = file.path
    ? `/api/projects/${projectId}/media?path=${encodeURIComponent(file.path)}`
    : undefined;
  const ext = file.name.split(".").pop()?.slice(0, 4) || "file";
  const body = (
    <>
      <span
        className={`mono grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[10px] font-semibold uppercase ${
          onAccent
            ? "bg-black/15 text-[var(--on-accent)]"
            : "bg-surface-2 text-ink-soft"
        }`}
      >
        {ext}
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium">{file.name}</p>
        {file.size != null ? (
          <p
            className={`mono text-[10px] ${
              onAccent ? "opacity-70" : "text-ink-soft"
            }`}
          >
            {formatBytes(file.size)}
          </p>
        ) : null}
      </div>
    </>
  );

  if (!href) {
    return (
      <div
        className={`flex max-w-[220px] items-center gap-2 rounded-xl border px-2.5 py-2 ${
          onAccent ? "border-black/20" : "border-line bg-surface"
        }`}
      >
        {body}
      </div>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={`flex max-w-[220px] items-center gap-2 rounded-xl border px-2.5 py-2 ${
        onAccent ? "border-black/20" : "border-line bg-surface"
      }`}
    >
      {body}
    </a>
  );
}
