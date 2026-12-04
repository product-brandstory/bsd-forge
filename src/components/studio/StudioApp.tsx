"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChatPanel,
  type ChatSendOptions,
  type PendingAttachment,
} from "@/components/studio/ChatPanel";
import { AccountMenu } from "@/components/studio/AccountMenu";
import { CreateProjectModal } from "@/components/studio/CreateProjectModal";
import { EditProjectModal } from "@/components/studio/EditProjectModal";
import { ForgeLogo } from "@/components/studio/ForgeLogo";
import { ProjectListItem } from "@/components/studio/ProjectListItem";
import {
  WorkspacePanel,
  type WorkspaceTab,
} from "@/components/studio/WorkspacePanel";
import type { FileNode, Project, StreamEvent } from "@/lib/types";

type ToolEvent = {
  id: string;
  name: string;
  detail?: string;
  imageUrl?: string;
};

export function StudioApp() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [agentMode, setAgentMode] = useState<"live" | "demo">("demo");
  const [hosted, setHosted] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [accountName, setAccountName] = useState("Account");
  const [accountEmail, setAccountEmail] = useState("");
  const [planLabel, setPlanLabel] = useState<string | null>(null);
  const [creditsLabel, setCreditsLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  /** Projects with an in-flight chat — each is independent. */
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<{
    id: number;
    title: string;
    body: string;
  } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [streamingText, setStreamingText] = useState("");
  const [toolEvents, setToolEvents] = useState<ToolEvent[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [activityLines, setActivityLines] = useState<string[]>([]);
  const [tree, setTree] = useState<FileNode[]>([]);
  const [workspaceFileUrl, setWorkspaceFileUrl] = useState<string | null>(null);
  const [indexFileUrl, setIndexFileUrl] = useState<string | null>(null);
  const [homepagePath, setHomepagePath] = useState<string | null>(null);
  const [pages, setPages] = useState<
    { path: string; fileUrl: string; label?: string }[]
  >([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [selectedFileUrl, setSelectedFileUrl] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [dockTab, setDockTab] = useState<WorkspaceTab | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** One AbortController per project so chatting in B never kills A's stream. */
  const abortByProjectRef = useRef(new Map<string, AbortController>());
  /** True only when the user hit Stop — tab close must not cancel the agent. */
  const userCancelRef = useRef(new Set<string>());
  const selectedIdRef = useRef<string | null>(null);
  const projectsRef = useRef<Project[]>([]);
  const streamCacheRef = useRef(
    new Map<
      string,
      {
        text: string;
        tools: ToolEvent[];
        status: string | null;
        activity: string[];
        error: string | null;
      }
    >(),
  );

  const selected = useMemo(
    () => projects.find((p) => p.id === selectedId) ?? null,
    [projects, selectedId],
  );
  const busy = Boolean(selectedId && busyIds.has(selectedId));

  selectedIdRef.current = selectedId;
  projectsRef.current = projects;

  function showToast(title: string, body: string) {
    const id = Date.now();
    setToast({ id, title, body });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4200);
  }

  function markBusy(projectId: string, on: boolean) {
    setBusyIds((prev) => {
      const wasBusy = prev.has(projectId);
      const next = new Set(prev);
      if (on) next.add(projectId);
      else next.delete(projectId);
      if (wasBusy && !on && !userCancelRef.current.has(projectId)) {
        const name =
          projectsRef.current.find((p) => p.id === projectId)?.name ||
          "Project";
        queueMicrotask(() => {
          showToast(
            "Agent finished",
            `${name} is ready for your next message.`,
          );
        });
      }
      return next;
    });
  }

  const applyCredits = useCallback((agent: number, image: number) => {
    setCreditsLabel(`${agent} agent · ${image} image`);
  }, []);

  const applyCreditsFromResponse = useCallback(
    (res: Response) => {
      const agent = res.headers.get("X-Forge-Agent-Credits");
      const image = res.headers.get("X-Forge-Image-Credits");
      if (agent != null && image != null) {
        applyCredits(Number(agent) || 0, Number(image) || 0);
        return true;
      }
      return false;
    },
    [applyCredits],
  );

  const refreshCredits = useCallback(async () => {
    const res = await fetch("/api/auth/me");
    if (!res.ok) return;
    const me = (await res.json()) as {
      credits?: { agent?: number; image?: number } | null;
    };
    if (me.credits) {
      applyCredits(me.credits.agent ?? 0, me.credits.image ?? 0);
    }
  }, [applyCredits]);

  const refreshProjects = useCallback(async () => {
    const res = await fetch("/api/projects");
    if (!res.ok) throw new Error("Could not load projects");
    const data = (await res.json()) as { projects: Project[] };
    setProjects(data.projects);
    return data.projects;
  }, []);

  const refreshFiles = useCallback(async (projectId: string) => {
    const res = await fetch(`/api/projects/${projectId}/files`);
    if (!res.ok) return;
    const data = (await res.json()) as {
      tree: FileNode[];
      workspaceFileUrl?: string;
      indexFileUrl?: string | null;
      homepagePath?: string | null;
      pages?: { path: string; fileUrl: string; label?: string }[];
    };
    setTree(data.tree);
    setWorkspaceFileUrl(data.workspaceFileUrl ?? null);
    setIndexFileUrl(data.indexFileUrl ?? null);
    setHomepagePath(data.homepagePath ?? null);
    setPages(data.pages ?? []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [healthRes, meRes, list] = await Promise.all([
          fetch("/api/health"),
          fetch("/api/auth/me"),
          refreshProjects(),
        ]);
        if (cancelled) return;
        if (healthRes.ok) {
          const health = (await healthRes.json()) as {
            agentMode?: "live" | "demo";
            hosted?: boolean;
            authRequired?: boolean;
          };
          if (health.agentMode) setAgentMode(health.agentMode);
          setHosted(Boolean(health.hosted));
          setAuthRequired(Boolean(health.authRequired));
        }
        if (meRes.ok) {
          const me = (await meRes.json()) as {
            needsPlan?: boolean;
            user?: { role?: string; email?: string; name?: string };
            plan?: { name?: string } | null;
            credits?: { agent?: number; image?: number } | null;
          };
          if (me.needsPlan && me.user?.role !== "super_admin") {
            window.location.href = "/plans";
            return;
          }
          setIsSuperAdmin(me.user?.role === "super_admin");
          setAccountName(me.user?.name || me.user?.email || "Account");
          setAccountEmail(me.user?.email || "");
          setPlanLabel(me.plan?.name ?? null);
          if (me.credits) {
            applyCredits(me.credits.agent ?? 0, me.credits.image ?? 0);
          }
        }
        if (list.length) {
          setSelectedId((current) => current ?? list[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load studio");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshProjects]);

  useEffect(() => {
    if (!selectedId) {
      setTree([]);
      setWorkspaceFileUrl(null);
      setIndexFileUrl(null);
      setHomepagePath(null);
      setPages([]);
      setSelectedPath(null);
      setSelectedFileUrl(null);
      setFileContent(null);
      setActivityLines([]);
      setStreamingText("");
      setToolEvents([]);
      setStatus(null);
      setError(null);
      return;
    }
    setSelectedPath(null);
    setSelectedFileUrl(null);
    setFileContent(null);

    const cached = streamCacheRef.current.get(selectedId);
    if (cached) {
      setStreamingText(cached.text);
      setToolEvents(cached.tools);
      setStatus(cached.status);
      setActivityLines(cached.activity);
      setError(cached.error);
    } else {
      setStreamingText("");
      setToolEvents([]);
      setStatus(null);
      setError(null);
      setActivityLines([`Workspace ready · project ${selectedId}`]);
    }
    void refreshFiles(selectedId);
    void resumeActiveRun(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resume only on project switch
  }, [selectedId, refreshFiles]);

  useEffect(() => {
    if (!busy) {
      setElapsedSec(0);
      return;
    }
    setElapsedSec(0);
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [busy]);

  function cacheStream(
    projectId: string,
    patch: Partial<{
      text: string;
      tools: ToolEvent[];
      status: string | null;
      activity: string[];
      error: string | null;
    }>,
  ) {
    const prev = streamCacheRef.current.get(projectId) ?? {
      text: "",
      tools: [] as ToolEvent[],
      status: null as string | null,
      activity: [] as string[],
      error: null as string | null,
    };
    const next = { ...prev, ...patch };
    streamCacheRef.current.set(projectId, next);
    if (selectedIdRef.current === projectId) {
      if (patch.text !== undefined) setStreamingText(patch.text);
      if (patch.tools !== undefined) setToolEvents(patch.tools);
      if (patch.status !== undefined) setStatus(patch.status);
      if (patch.activity !== undefined) setActivityLines(patch.activity);
      if (patch.error !== undefined) setError(patch.error);
    }
  }

  async function handleCancel() {
    if (!selectedId) return;
    userCancelRef.current.add(selectedId);
    const controller = abortByProjectRef.current.get(selectedId);
    controller?.abort();
    abortByProjectRef.current.delete(selectedId);
    await fetch(`/api/projects/${selectedId}/cancel`, { method: "POST" }).catch(
      () => null,
    );
    markBusy(selectedId, false);
    const cached = streamCacheRef.current.get(selectedId);
    const activity = [...(cached?.activity ?? activityLines), "── stopped by you ──"];
    cacheStream(selectedId, {
      status: null,
      text: "",
      tools: [],
      activity,
      error: null,
    });
    userCancelRef.current.delete(selectedId);
  }

  async function waitForBackgroundReply(projectId: string, priorMsgCount: number) {
    cacheStream(projectId, {
      status: "working in background…",
      error: null,
      activity: [
        ...(streamCacheRef.current.get(projectId)?.activity ?? []),
        "── tab closed / connection lost · agent kept running on server ──",
      ],
    });
    markBusy(projectId, true);

    for (let i = 0; i < 90; i++) {
      if (userCancelRef.current.has(projectId)) return false;
      await new Promise((r) => setTimeout(r, 2000));
      try {
        const activeRes = await fetch(`/api/projects/${projectId}/chat`);
        if (activeRes.ok) {
          const active = (await activeRes.json()) as { active?: boolean };
          if (!active.active) {
            const list = await refreshProjects();
            const fresh = list.find((p) => p.id === projectId);
            if (fresh && fresh.messages.length > priorMsgCount) {
              void refreshCredits();
              cacheStream(projectId, {
                status: null,
                text: "",
                tools: [],
                error: null,
                activity: [
                  ...(streamCacheRef.current.get(projectId)?.activity ?? []),
                  "── reply ready (background) ──",
                ],
              });
              if (selectedIdRef.current === projectId) {
                await refreshFiles(projectId);
              }
              return true;
            }
            break;
          }
        }
      } catch {
        // keep polling
      }
    }

    const list = await refreshProjects().catch(() => null);
    const fresh = list?.find((p) => p.id === projectId);
    if (!fresh || fresh.messages.length <= priorMsgCount) {
      const msg =
        "No reply yet — the agent may still be starting. Send again, or check Activity.";
      cacheStream(projectId, {
        status: null,
        error: msg,
        activity: [
          ...(streamCacheRef.current.get(projectId)?.activity ?? []),
          `── ${msg} ──`,
        ],
      });
      if (selectedIdRef.current === projectId) setError(msg);
    }
    return false;
  }

  async function consumeChatStream(
    projectId: string,
    res: Response,
    seed: {
      gotAssistant: boolean;
      liveText: string;
      liveTools: ToolEvent[];
      liveActivity: string[];
    },
  ) {
    let gotAssistant = seed.gotAssistant;
    let finishedCleanly = false;
    let liveText = seed.liveText;
    let liveTools = seed.liveTools;
    let liveActivity = seed.liveActivity;

    if (!res.body) {
      throw new Error("No stream from server — retry once");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() ?? "";

      for (const part of parts) {
        const line = part.split("\n").find((l) => l.startsWith("data: "));
        if (!line) continue;
        const payload = line.slice(6);
        if (payload === "[DONE]") continue;

        let event: StreamEvent;
        try {
          event = JSON.parse(payload) as StreamEvent;
        } catch {
          continue;
        }

        if (event.type === "heartbeat") continue;

        if (event.type === "assistant") {
          gotAssistant = true;
          liveText += event.text;
          cacheStream(projectId, { text: liveText, error: null });
        } else if (event.type === "thinking") {
          liveActivity = [
            ...liveActivity,
            `thinking: ${event.text.slice(0, 180)}`,
          ];
          cacheStream(projectId, { activity: liveActivity });
        } else if (event.type === "terminal") {
          const line =
            event.line.length > 420
              ? `${event.line.slice(0, 420)}…`
              : event.line;
          liveActivity = [...liveActivity, line];
          cacheStream(projectId, { activity: liveActivity });
        } else if (event.type === "image") {
          liveTools = [
            ...liveTools,
            {
              id: `${Date.now()}-img-${liveTools.length}`,
              name: "studioroom",
              detail: event.path,
              imageUrl: event.url,
            },
          ];
          liveActivity = [
            ...liveActivity,
            `▶ image ready · ${event.path}`,
          ];
          cacheStream(projectId, {
            tools: liveTools,
            activity: liveActivity,
          });
          if (typeof event.imageCredits === "number") {
            // Keep agent count; refresh full balance from me when unknown
            void refreshCredits();
          }
        } else if (event.type === "tool") {
          liveTools = [
            ...liveTools,
            {
              id: `${Date.now()}-${liveTools.length}`,
              name: event.name,
              detail: event.detail,
            },
          ];
          {
            const detail = (event.detail ?? "").slice(0, 280);
            liveActivity = [
              ...liveActivity,
              `[${event.name}${event.status ? `:${event.status}` : ""}] ${detail}`.trim(),
            ];
          }
          cacheStream(projectId, {
            tools: liveTools,
            activity: liveActivity,
          });
        } else if (event.type === "status") {
          const next = event.status.toLowerCase();
          if (next === "reconnected") {
            cacheStream(projectId, { status: "reconnected · catching up…" });
          } else if (next !== "running" && next !== "creating" && next !== "queued") {
            cacheStream(projectId, { status: event.status });
          } else {
            const cur = streamCacheRef.current.get(projectId)?.status;
            cacheStream(projectId, { status: cur || "working…" });
          }
        } else if (event.type === "error") {
          if (!gotAssistant) {
            cacheStream(projectId, { error: event.message });
          } else {
            liveActivity = [...liveActivity, `note: ${event.message}`];
            cacheStream(projectId, { activity: liveActivity });
          }
        } else if (event.type === "done") {
          finishedCleanly = true;
          void refreshCredits();
          const list = await refreshProjects();
          const fresh = list.find((p) => p.id === event.projectId);
          if (fresh) {
            setProjects((prev) =>
              prev.map((p) => (p.id === fresh.id ? fresh : p)),
            );
          }
          liveActivity = [
            ...liveActivity,
            "── ready for your next message ──",
          ];
          cacheStream(projectId, {
            text: "",
            tools: [],
            status: null,
            error: null,
            activity: liveActivity,
          });
          if (selectedIdRef.current === event.projectId) {
            await refreshFiles(event.projectId);
          }
        }
      }
    }

    return { gotAssistant, finishedCleanly, liveText, liveTools, liveActivity };
  }

  async function resumeActiveRun(projectId: string) {
    // Already listening on this project (active send) — don't double-attach
    if (abortByProjectRef.current.has(projectId)) return;

    try {
      const statusRes = await fetch(`/api/projects/${projectId}/chat`);
      if (!statusRes.ok) return;
      const statusData = (await statusRes.json()) as {
        active?: boolean;
      };
      if (!statusData.active) return;

      const controller = new AbortController();
      abortByProjectRef.current.set(projectId, controller);
      markBusy(projectId, true);
      cacheStream(projectId, {
        status: "reconnecting…",
        error: null,
        activity: [
          ...(streamCacheRef.current.get(projectId)?.activity ?? [
            `Workspace ready · project ${projectId}`,
          ]),
          "── agent still running · reattached ──",
        ],
      });

      const res = await fetch(
        `/api/projects/${projectId}/chat?stream=1`,
        { signal: controller.signal },
      );
      if (!res.ok || !res.body) {
        const prior = projects.find((p) => p.id === projectId)?.messages.length ?? 0;
        await waitForBackgroundReply(projectId, prior);
        return;
      }

      const result = await consumeChatStream(projectId, res, {
        gotAssistant: false,
        liveText: "",
        liveTools: [],
        liveActivity: streamCacheRef.current.get(projectId)?.activity ?? [],
      });

      if (!result.finishedCleanly && !userCancelRef.current.has(projectId)) {
        const prior =
          projects.find((p) => p.id === projectId)?.messages.length ?? 0;
        await waitForBackgroundReply(projectId, prior);
      }
    } catch (err) {
      const aborted =
        (err instanceof DOMException && err.name === "AbortError") ||
        (err instanceof Error && err.name === "AbortError");
      if (aborted && userCancelRef.current.has(projectId)) return;
      if (!aborted) {
        const prior =
          projects.find((p) => p.id === projectId)?.messages.length ?? 0;
        await waitForBackgroundReply(projectId, prior);
      }
    } finally {
      if (abortByProjectRef.current.get(projectId)) {
        // only clear if still ours — resume may have been replaced by send
      }
      markBusy(projectId, false);
    }
  }

  async function openFile(path: string) {
    if (!selectedId) return;
    setDockTab("files");
    setSelectedPath(path);
    const isImage = /\.(jpe?g|png|webp|gif|svg|avif|bmp)$/i.test(path);
    if (isImage) {
      // Preview via site API — don't load binary as text into chat/files pane
      setFileContent("");
      setSelectedFileUrl(
        `/api/projects/${selectedId}/site/${path
          .split("/")
          .map((p) => encodeURIComponent(p))
          .join("/")}`,
      );
      return;
    }
    const res = await fetch(
      `/api/projects/${selectedId}/files?path=${encodeURIComponent(path)}`,
    );
    if (!res.ok) {
      setFileContent("Could not read this file.");
      setSelectedFileUrl(null);
      return;
    }
    const data = (await res.json()) as { content: string; fileUrl?: string };
    setFileContent(data.content);
    setSelectedFileUrl(data.fileUrl ?? null);
  }

  async function handleCreate(input: { name: string; description: string }) {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Create failed");
      }
      const data = (await res.json()) as { project: Project };
      setProjects((prev) => [data.project, ...prev]);
      setSelectedId(data.project.id);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdateProject(input: {
    name: string;
    description: string;
  }) {
    if (!editingProject) return;
    setSavingEdit(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${editingProject.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => null)) as {
        project?: Project;
        error?: string;
      } | null;
      if (!res.ok || !data?.project) {
        throw new Error(data?.error || "Update failed");
      }
      setProjects((prev) =>
        prev.map((p) => (p.id === data.project!.id ? data.project! : p)),
      );
      setEditingProject(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(project: Project) {
    const ok = window.confirm(
      `Delete "${project.name}" from Forge?\n\nChat history is removed. The Desktop folder is kept.`,
    );
    if (!ok) return;

    if (selectedId === project.id) {
      abortByProjectRef.current.get(project.id)?.abort();
      abortByProjectRef.current.delete(project.id);
      markBusy(project.id, false);
      streamCacheRef.current.delete(project.id);
      setStatus(null);
      setStreamingText("");
      setToolEvents([]);
      setDockTab(null);
      await fetch(`/api/projects/${project.id}/cancel`, { method: "POST" }).catch(
        () => null,
      );
      await fetch(`/api/projects/${project.id}/preview`, {
        method: "DELETE",
      }).catch(() => null);
    }

    try {
      const res = await fetch(`/api/projects/${project.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Delete failed");
      }
      const next = projects.filter((p) => p.id !== project.id);
      setProjects(next);
      if (selectedId === project.id) {
        setSelectedId(next[0]?.id ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function handleSend(
    message: string,
    attachments: PendingAttachment[] = [],
    options: ChatSendOptions = { mode: "decide", modelId: "composer-2.5" },
  ) {
    if (!selected) return;
    if (!message.trim() && attachments.length === 0) return;

    const projectId = selected.id;
    const images = attachments.filter((a) => a.kind === "image");
    const files = attachments.filter((a) => a.kind === "file");

    // Only abort this project's prior request — never another project's agent.
    abortByProjectRef.current.get(projectId)?.abort();
    const controller = new AbortController();
    abortByProjectRef.current.set(projectId, controller);

    markBusy(projectId, true);

    const attachNote = [
      images.length
        ? `${images.length} image${images.length === 1 ? "" : "s"}`
        : null,
      files.length
        ? `${files.length} file${files.length === 1 ? "" : "s"}`
        : null,
    ]
      .filter(Boolean)
      .join(", ");

    const startActivity = [
      ...(streamCacheRef.current.get(projectId)?.activity ??
        (selectedIdRef.current === projectId ? activityLines : [])),
      "",
      `── ${new Date().toLocaleTimeString()} · you ──`,
      message.slice(0, 200) ||
        (attachments.length ? "(attachment message)" : ""),
      ...(attachNote ? [`attached ${attachNote}`] : []),
      `mode ${options.mode} · model ${options.modelId}`,
    ];

    cacheStream(projectId, {
      text: "",
      tools: [],
      status: "sending…",
      error: null,
      activity: startActivity,
    });

    const optimistic: Project = {
      ...selected,
      messages: [
        ...selected.messages,
        {
          id: `local-${Date.now()}`,
          role: "user",
          content:
            message.trim() ||
            (files.length
              ? "Please review the attached file(s) and help with what I need."
              : "Please look at the attached image(s) and help with what you see."),
          createdAt: new Date().toISOString(),
          images: images.map((image) => ({
            id: image.id,
            name: image.name,
            mimeType: image.mimeType,
            previewUrl: image.previewUrl,
            width: image.width,
            height: image.height,
          })),
          files: files.map((file) => ({
            id: file.id,
            name: file.name,
            mimeType: file.mimeType,
            size: file.size,
          })),
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? optimistic : p)),
    );

    const priorMsgCount = optimistic.messages.length;
    let gotAssistant = false;
    let liveActivity = startActivity;
    let runStarted = false;

    try {
      // Upload binaries via multipart first — never put large base64 in chat JSON
      // (that is what caused frequent HTTP 413 from Nginx).
      cacheStream(projectId, { status: "uploading…" });
      const uploaded: Array<{
        id: string;
        name: string;
        mimeType: string;
        path: string;
        kind: "image" | "file";
        size?: number;
        width?: number;
        height?: number;
      }> = [];

      for (const item of [...images, ...files]) {
        const body = new FormData();
        if (item.file) {
          body.append("file", item.file, item.name);
        } else if (item.data) {
          const bin = Uint8Array.from(atob(item.data), (c) => c.charCodeAt(0));
          body.append(
            "file",
            new Blob([bin], { type: item.mimeType }),
            item.name,
          );
        } else {
          throw new Error(`Missing file data for ${item.name}`);
        }
        body.append("name", item.name);
        body.append("mimeType", item.mimeType);
        body.append("kind", item.kind);
        if (item.width) body.append("width", String(item.width));
        if (item.height) body.append("height", String(item.height));

        const up = await fetch(`/api/projects/${projectId}/attachments`, {
          method: "POST",
          body,
          signal: controller.signal,
        });
        const upData = (await up.json().catch(() => null)) as {
          error?: string;
          attachment?: {
            id: string;
            name: string;
            mimeType: string;
            path: string;
            kind: "image" | "file";
            size?: number;
            width?: number;
            height?: number;
          };
        } | null;
        if (!up.ok || !upData?.attachment) {
          throw new Error(
            upData?.error ||
              (up.status === 413
                ? "Upload blocked by reverse proxy (HTTP 413). Set Nginx client_max_body_size 512m and reload."
                : `Upload failed (${up.status})`),
          );
        }
        uploaded.push(upData.attachment);
        liveActivity = [
          ...liveActivity,
          `▶ uploaded ${upData.attachment.name} → ${upData.attachment.path}`,
        ];
        cacheStream(projectId, { activity: liveActivity, status: "uploading…" });
      }

      cacheStream(projectId, { status: "sending…" });
      const res = await fetch(`/api/projects/${projectId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: message ?? "",
          mode: options.mode,
          modelId: options.modelId,
          // Prefer path refs from multipart upload (small JSON).
          uploaded,
          images: [],
          files: [],
        }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        const msg =
          data?.error ||
          (res.status === 413
            ? "Upload blocked by the reverse proxy (HTTP 413). On the server set Nginx client_max_body_size 512m and reload (see deploy/nginx-forge.conf)."
            : res.status === 401
              ? "Session expired — sign in again."
              : res.status === 402
                ? "Not enough credits or plan required."
                : `Chat failed (${res.status})`);
        // Do not treat API errors as "connection dropped" — surface them.
        await refreshProjects().catch(() => null);
        cacheStream(projectId, {
          error: msg,
          status: null,
          text: "",
          tools: [],
          activity: [...liveActivity, `── error · ${msg} ──`],
        });
        setError(msg);
        return;
      }

      // Successful chat POST always starts a durable server run.
      runStarted = true;

      if (!applyCreditsFromResponse(res)) {
        void refreshCredits();
      }

      const result = await consumeChatStream(projectId, res, {
        gotAssistant: false,
        liveText: "",
        liveTools: [],
        liveActivity,
      });
      gotAssistant = result.gotAssistant;
      liveActivity = result.liveActivity;

      if (!result.finishedCleanly && !userCancelRef.current.has(projectId)) {
        await refreshProjects().catch(() => null);
        if (selectedIdRef.current === projectId) {
          await refreshFiles(projectId);
        }
        if (gotAssistant) {
          liveActivity = [
            ...liveActivity,
            "── stream ended · project refreshed · you can keep chatting ──",
          ];
          cacheStream(projectId, {
            text: "",
            error: null,
            activity: liveActivity,
            status: null,
            tools: [],
          });
        } else if (runStarted) {
          // Agent keeps running on the server — wait for persisted reply
          await waitForBackgroundReply(projectId, priorMsgCount);
        }
      }
    } catch (err) {
      const aborted =
        (err instanceof DOMException && err.name === "AbortError") ||
        (err instanceof Error && err.name === "AbortError");
      await refreshProjects().catch(() => null);
      if (aborted && userCancelRef.current.has(projectId)) {
        liveActivity = [...liveActivity, "── stopped ──"];
        cacheStream(projectId, {
          error: null,
          activity: liveActivity,
          status: null,
        });
      } else if (aborted && runStarted) {
        // Tab close / network drop after the run began — wait for background result
        await waitForBackgroundReply(projectId, priorMsgCount);
      } else if (!aborted && !gotAssistant) {
        const msg =
          err instanceof Error ? err.message : "Could not reach the agent";
        cacheStream(projectId, {
          error: msg,
          status: null,
          text: "",
          tools: [],
          activity: [...liveActivity, `── error · ${msg} ──`],
        });
        setError(msg);
        if (runStarted) {
          await waitForBackgroundReply(projectId, priorMsgCount);
        }
      } else {
        liveActivity = [
          ...liveActivity,
          `note: ${err instanceof Error ? err.message : "network hiccup"} — reply kept`,
        ];
        cacheStream(projectId, {
          error: null,
          activity: liveActivity,
          text: "",
          tools: [],
          status: null,
        });
      }
    } finally {
      void refreshCredits();
      if (abortByProjectRef.current.get(projectId) === controller) {
        abortByProjectRef.current.delete(projectId);
      }
      markBusy(projectId, false);
      const cached = streamCacheRef.current.get(projectId);
      if (cached) {
        cacheStream(projectId, {
          text: "",
          tools: [],
          status: cached.status?.includes("background")
            ? cached.status
            : null,
          activity: cached.activity,
          error: cached.error,
        });
      }
    }
  }

  return (
    <div className="studio-shell flex h-dvh min-h-0 flex-col overflow-x-hidden overflow-y-hidden">
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="studio-toast"
        >
          <div className="studio-toast-title">{toast.title}</div>
          <div className="studio-toast-body">{toast.body}</div>
          <button
            type="button"
            className="studio-toast-close"
            aria-label="Dismiss"
            onClick={() => setToast(null)}
          >
            ×
          </button>
        </div>
      ) : null}
      <header className="studio-topbar flex shrink-0 items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <ForgeLogo />
        <div className="flex items-center justify-end gap-2 sm:gap-3">
          {planLabel ? (
            <a
              href="/plans"
              className="studio-chip hidden sm:inline-flex"
              title="Change plan"
            >
              {planLabel}
            </a>
          ) : null}
          {creditsLabel ? (
            <span
              className="studio-chip hidden md:inline-flex"
              title="Remaining plan credits"
            >
              Credits: {creditsLabel}
            </span>
          ) : null}
          {authRequired && accountEmail ? (
            <AccountMenu
              name={accountName}
              email={accountEmail}
              isSuperAdmin={isSuperAdmin}
              planLabel={planLabel}
              creditsLabel={creditsLabel}
            />
          ) : null}
        </div>
      </header>

      {error ? (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[color-mix(in_oklab,var(--danger)_35%,var(--line))] bg-[color-mix(in_oklab,var(--danger)_16%,var(--surface))] px-4 py-2 text-sm text-danger sm:px-5">
          <span>{error}</span>
          <button
            type="button"
            className="shrink-0 text-xs font-semibold underline"
            onClick={() => setError(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="flex min-h-0 w-full flex-1">
        <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="studio-projects hidden min-h-0 border-r border-[color-mix(in_oklab,white_8%,transparent)] lg:flex lg:flex-col">
          <div className="flex min-h-0 flex-1 flex-col px-3 py-4">
            <button
              type="button"
              className="btn btn-mint w-full px-3.5 py-2 text-sm"
              onClick={() => setModalOpen(true)}
            >
              New project
            </button>
            <div className="studio-projects-label mt-4 px-2 text-[11px] font-semibold uppercase tracking-[0.14em]">
              Projects
            </div>
            {loading ? (
              <p className="studio-projects-label mt-4 px-2 text-sm">Loading…</p>
            ) : projects.length === 0 ? (
              <div className="studio-projects-empty mt-4 rounded-2xl p-4 text-sm leading-relaxed">
                No projects yet. Create one to spin up its agent.
              </div>
            ) : (
              <ul className="studio-scroll mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto">
                {projects.map((project) => (
                  <ProjectListItem
                    key={project.id}
                    project={project}
                    active={project.id === selectedId}
                    busy={busyIds.has(project.id)}
                    onSelect={() => setSelectedId(project.id)}
                    onEdit={() => setEditingProject(project)}
                    onDelete={() => void handleDelete(project)}
                  />
                ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Mobile project picker */}
        <div className="flex items-center gap-2 border-b border-line/70 bg-surface/60 px-3 py-2 lg:hidden">
          <select
            className="field min-w-0 flex-1 py-2 text-sm"
            value={selectedId ?? ""}
            onChange={(e) => setSelectedId(e.target.value || null)}
          >
            <option value="">Select project</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-mint shrink-0 px-3 py-2 text-sm"
            onClick={() => setModalOpen(true)}
          >
            New
          </button>
        </div>

        <main className="studio-main min-h-0 min-w-0 overflow-hidden border-b border-line/70 lg:border-b-0">
          {selected ? (
            <ChatPanel
              project={selected}
              agentMode={agentMode}
              hosted={hosted}
              indexFileUrl={indexFileUrl}
              homepagePath={homepagePath}
              pages={pages}
              streamingText={streamingText}
              toolEvents={toolEvents}
              status={status}
              busy={busy}
              elapsedSec={elapsedSec}
              onSend={handleSend}
              onCancel={handleCancel}
            />
          ) : (
            <div className="grid h-full place-items-center px-6 py-16 text-center">
              <div>
                <h2 className="display text-4xl tracking-tight">
                  Pick or create a project
                </h2>
                <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-soft">
                  Each project gets its own Cursor agent and disk workspace.
                </p>
                <button
                  type="button"
                  className="btn btn-mint mt-6"
                  onClick={() => setModalOpen(true)}
                >
                  Create first project
                </button>
              </div>
            </div>
          )}
        </main>
        </div>

        <WorkspacePanel
          projectId={selectedId}
          workspacePath={selected?.workspacePath ?? null}
          workspaceFileUrl={workspaceFileUrl}
          indexFileUrl={indexFileUrl}
          homepagePath={homepagePath}
          pages={pages}
          tree={tree}
          selectedPath={selectedPath}
          selectedFileUrl={selectedFileUrl}
          fileContent={fileContent}
          activityLines={activityLines}
          openTab={dockTab}
          onOpenTab={setDockTab}
          hosted={hosted}
          onSelectFile={openFile}
          onRefreshFiles={() => {
            if (selectedId) void refreshFiles(selectedId);
          }}
          onCloseFile={() => {
            setSelectedPath(null);
            setSelectedFileUrl(null);
            setFileContent(null);
          }}
        />
      </div>

      <CreateProjectModal
        open={modalOpen}
        busy={creating}
        onClose={() => setModalOpen(false)}
        onCreate={handleCreate}
      />
      <EditProjectModal
        open={Boolean(editingProject)}
        project={editingProject}
        busy={savingEdit}
        onClose={() => setEditingProject(null)}
        onSave={handleUpdateProject}
      />
    </div>
  );
}
