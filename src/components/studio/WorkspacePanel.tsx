"use client";

import { useEffect, useRef, useState } from "react";
import { FileTree } from "@/components/studio/FileTree";
import {
  FileUrlBar,
  type PageLink,
} from "@/components/studio/FileUrlBar";
import type { FileNode } from "@/lib/types";

export type WorkspaceTab = "files" | "terminal" | "preview";

type PreviewState = {
  status: "stopped" | "starting" | "running" | "error";
  port: number | null;
  url: string | null;
  command: string | null;
  logs: string[];
  error: string | null;
};

type Props = {
  projectId: string | null;
  workspacePath: string | null;
  workspaceFileUrl: string | null;
  indexFileUrl: string | null;
  homepagePath?: string | null;
  pages?: PageLink[];
  tree: FileNode[];
  selectedPath: string | null;
  selectedFileUrl: string | null;
  fileContent: string | null;
  activityLines: string[];
  openTab: WorkspaceTab | null;
  onOpenTab: (tab: WorkspaceTab | null) => void;
  hosted?: boolean;
  onSelectFile: (path: string) => void;
  onRefreshFiles: () => void;
  onCloseFile: () => void;
};

const TABS: { id: WorkspaceTab; label: string; title: string }[] = [
  { id: "files", label: "Files", title: "Project files" },
  { id: "terminal", label: "Term", title: "Agent terminal" },
  { id: "preview", label: "View", title: "Preview" },
];

function IconFiles({ active }: { active?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <path
        d="M3.5 4.5h4L8.8 6H14.5v7.5a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1V4.5z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        opacity={active ? 1 : 0.85}
      />
    </svg>
  );
}

function IconTerminal({ active }: { active?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <rect
        x="2.5"
        y="3.5"
        width="13"
        height="11"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.4"
        opacity={active ? 1 : 0.85}
      />
      <path
        d="M5 8.5 7 10.5 5 12.5M9.5 12.5H13"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconPreview({ active }: { active?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <rect
        x="2.5"
        y="3.5"
        width="13"
        height="11"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.4"
        opacity={active ? 1 : 0.85}
      />
      <path d="M2.5 6.5h13" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="4.6" cy="5" r="0.6" fill="currentColor" />
      <circle cx="6.4" cy="5" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function WorkspacePanel({
  projectId,
  workspacePath,
  workspaceFileUrl,
  indexFileUrl,
  homepagePath = null,
  pages = [],
  tree,
  selectedPath,
  selectedFileUrl,
  fileContent,
  activityLines,
  openTab,
  onOpenTab,
  hosted = false,
  onSelectFile,
  onRefreshFiles,
  onCloseFile,
}: Props) {
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewMode, setPreviewMode] = useState<"static" | "server">("static");
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [previewPagePath, setPreviewPagePath] = useState(
    homepagePath || pages[0]?.path || "index.html",
  );
  const termRef = useRef<HTMLPreElement>(null);
  const previewLogRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const preferred = homepagePath || pages[0]?.path;
    if (!preferred) return;
    if (
      !pages.length ||
      pages.some((p) => p.path === previewPagePath)
    ) {
      if (!pages.length) setPreviewPagePath(preferred);
      return;
    }
    setPreviewPagePath(preferred);
  }, [homepagePath, pages, previewPagePath]);

  const staticPreviewUrl = projectId
    ? `/api/projects/${projectId}/site/${previewPagePath
        .split("/")
        .map((part) => encodeURIComponent(part))
        .join("/")}`
    : null;

  useEffect(() => {
    termRef.current?.scrollTo({ top: termRef.current.scrollHeight });
  }, [activityLines, openTab]);

  useEffect(() => {
    previewLogRef.current?.scrollTo({ top: previewLogRef.current.scrollHeight });
  }, [preview?.logs, openTab]);

  useEffect(() => {
    if (!projectId) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/projects/${projectId}/preview`);
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { preview: PreviewState };
      setPreview(data.preview);
      if (data.preview.status === "running") setPreviewMode("server");
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    if (!projectId || preview?.status !== "starting") return;
    const id = window.setInterval(async () => {
      const res = await fetch(`/api/projects/${projectId}/preview`);
      if (!res.ok) return;
      const data = (await res.json()) as { preview: PreviewState };
      setPreview(data.preview);
      if (data.preview.status === "running") setPreviewMode("server");
    }, 1000);
    return () => window.clearInterval(id);
  }, [projectId, preview?.status]);

  async function startPreview() {
    if (!projectId) return;
    setPreviewBusy(true);
    setPreviewMode("server");
    try {
      const res = await fetch(`/api/projects/${projectId}/preview`, {
        method: "POST",
      });
      const data = (await res.json()) as { preview: PreviewState; error?: string };
      setPreview(data.preview);
      if (data.preview.status === "error") {
        // Fall back to static site if HTML exists
        if (indexFileUrl) setPreviewMode("static");
      }
    } catch (err) {
      setPreview({
        status: "error",
        port: null,
        url: null,
        command: null,
        logs: [],
        error: err instanceof Error ? err.message : "Preview failed",
      });
      if (indexFileUrl) setPreviewMode("static");
    } finally {
      setPreviewBusy(false);
    }
  }

  async function stopPreview() {
    if (!projectId) return;
    setPreviewBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/preview`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { preview: PreviewState };
      setPreview(data.preview);
      setPreviewMode(indexFileUrl ? "static" : "server");
    } finally {
      setPreviewBusy(false);
    }
  }

  function toggle(tab: WorkspaceTab) {
    onOpenTab(openTab === tab ? null : tab);
  }

  async function downloadZip() {
    if (!projectId || downloadBusy) return;
    setDownloadBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/download`);
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error || `Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] || "project.zip";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Download failed");
    } finally {
      setDownloadBusy(false);
    }
  }

  const folderLabel = workspacePath
    ? workspacePath.split("/").filter(Boolean).slice(-2).join("/")
    : null;

  const selectedIsImage = Boolean(
    selectedPath &&
      /\.(jpe?g|png|webp|gif|svg|avif|bmp)$/i.test(selectedPath),
  );

  const iframeSrc =
    previewMode === "server" && preview?.status === "running" && preview.url
      ? preview.url
      : staticPreviewUrl && indexFileUrl
        ? staticPreviewUrl
        : null;

  return (
    <div className="flex h-full min-h-0 shrink-0">
      {/* Expandable details panel */}
      <aside
        className={`studio-side flex h-full min-h-0 flex-col overflow-hidden border-l border-line/70 transition-[width] duration-200 ease-out ${
          openTab ? "w-[min(100vw,380px)]" : "w-0 border-l-0"
        }`}
        aria-hidden={!openTab}
      >
        {openTab ? (
          <div className="flex h-full min-h-0 w-[min(100vw,380px)] flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/70 px-3 py-2.5">
              <div className="text-sm font-semibold text-ink">
                {TABS.find((t) => t.id === openTab)?.title}
              </div>
              <div className="flex items-center gap-1.5">
                {openTab === "files" && projectId ? (
                  <>
                    <button
                      type="button"
                      className="studio-chip"
                      onClick={() => void downloadZip()}
                      disabled={downloadBusy}
                      title="Download all project files as a ZIP"
                    >
                      {downloadBusy ? "Zipping…" : "Download"}
                    </button>
                    <button
                      type="button"
                      className="studio-chip"
                      onClick={onRefreshFiles}
                    >
                      Refresh
                    </button>
                  </>
                ) : null}
                {openTab === "preview" && projectId ? (
                  preview?.status === "running" ? (
                    <button
                      type="button"
                      className="studio-chip"
                      onClick={stopPreview}
                      disabled={previewBusy}
                    >
                      Stop server
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="studio-chip"
                      onClick={startPreview}
                      disabled={previewBusy}
                      title="Start npm/dev server when needed"
                    >
                      {previewBusy ? "Starting…" : "Dev server"}
                    </button>
                  )
                ) : null}
                <button
                  type="button"
                  className="studio-chip"
                  aria-label="Close panel"
                  onClick={() => onOpenTab(null)}
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {!projectId ? (
                <p className="px-5 py-10 text-center text-sm leading-relaxed text-ink-soft">
                  Select a project first.
                </p>
              ) : openTab === "files" ? (
                <>
                  <div className="shrink-0 space-y-2 border-b border-line/70 px-3 py-3">
                    {pages.length || indexFileUrl || workspaceFileUrl ? (
                      <FileUrlBar
                        projectId={projectId}
                        pages={pages}
                        fileUrl={indexFileUrl || workspaceFileUrl || ""}
                        relativePath={homepagePath || ""}
                        label={folderLabel || undefined}
                        compact
                        hosted={hosted}
                      />
                    ) : null}
                  </div>
                  <div className="studio-scroll min-h-0 flex-1 overflow-y-auto px-2 py-3">
                    <FileTree
                      tree={tree}
                      selectedPath={selectedPath}
                      onSelect={onSelectFile}
                    />
                  </div>
                  {selectedPath && fileContent !== null ? (
                    <div className="flex max-h-[45%] min-h-0 shrink-0 flex-col border-t border-line/70 bg-surface/50">
                      <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-2.5">
                        <span className="mono truncate text-xs text-ink-soft">
                          {selectedPath}
                        </span>
                        <button
                          type="button"
                          className="studio-chip"
                          onClick={onCloseFile}
                        >
                          Close
                        </button>
                      </div>
                      {selectedFileUrl && !selectedIsImage ? (
                        <div className="shrink-0 px-3 pb-2">
                          <FileUrlBar
                            projectId={projectId}
                            fileUrl={selectedFileUrl}
                            relativePath={selectedPath}
                            compact
                            hosted={hosted}
                          />
                        </div>
                      ) : null}
                      {selectedIsImage && selectedFileUrl ? (
                        <div className="studio-scroll min-h-0 flex-1 overflow-auto px-3 pb-3">
                          <a
                            href={selectedFileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="block overflow-hidden rounded-xl border border-line/70 bg-surface-2"
                            title="Open full image"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={selectedFileUrl}
                              alt={selectedPath}
                              className="max-h-52 w-full object-contain"
                            />
                          </a>
                          <div className="mt-2 flex items-center gap-2">
                            <a
                              href={selectedFileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="studio-chip studio-chip-strong"
                            >
                              Open ↗
                            </a>
                          </div>
                        </div>
                      ) : (
                        <pre className="studio-scroll min-h-0 flex-1 overflow-auto px-4 pb-4 text-[12px] leading-relaxed text-ink-soft">
                          {fileContent}
                        </pre>
                      )}
                    </div>
                  ) : null}
                </>
              ) : openTab === "terminal" ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="shrink-0 border-b border-line/70 px-4 py-2.5 text-xs text-ink-soft">
                    Live agent activity — tools, shell, and status
                  </div>
                  <pre
                    ref={termRef}
                    className="studio-term studio-scroll min-h-0 min-w-0 flex-1 overflow-auto whitespace-pre-wrap break-all px-4 py-3.5 font-mono text-[11px] leading-relaxed"
                  >
                    {activityLines.length
                      ? activityLines.join("\n")
                      : "No activity yet.\nSend a chat message — tool and shell output appears here."}
                  </pre>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="shrink-0 space-y-2 border-b border-line/70 px-3 py-3">
                    {pages.length || indexFileUrl ? (
                      <FileUrlBar
                        projectId={projectId}
                        pages={pages}
                        fileUrl={indexFileUrl || ""}
                        relativePath={homepagePath || "index.html"}
                        label="Page"
                        compact
                        hosted={hosted}
                        onSelect={(page) => setPreviewPagePath(page.path)}
                      />
                    ) : null}
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-ink">
                          {preview?.status === "running"
                            ? "Dev server running"
                            : iframeSrc
                              ? "Static preview"
                              : preview?.status === "error"
                                ? "Preview error"
                                : "No index.html yet"}
                        </div>
                        <div className="mono truncate text-[10px] text-ink-soft">
                          {preview?.status === "running"
                            ? preview.url
                            : iframeSrc
                              ? "Served from workspace"
                              : preview?.error || "Ask the agent to create a page"}
                        </div>
                      </div>
                      {iframeSrc ? (
                        <a
                          href={iframeSrc}
                          target="_blank"
                          rel="noreferrer"
                          className="studio-chip shrink-0"
                        >
                          Open ↗
                        </a>
                      ) : null}
                    </div>
                  </div>

                  {iframeSrc ? (
                    <iframe
                      key={iframeSrc}
                      title="Project preview"
                      src={iframeSrc}
                      className="min-h-0 flex-1 border-0 bg-surface"
                    />
                  ) : (
                    <div className="flex min-h-0 flex-1 flex-col">
                      <div className="px-4 py-5 text-sm leading-relaxed text-ink-soft">
                        {preview?.error ? (
                          <p className="text-danger">{preview.error}</p>
                        ) : (
                          <p>
                            Preview appears here once the project has an{" "}
                            <code className="mono">index.html</code>, or after you
                            start a dev server.
                          </p>
                        )}
                      </div>
                      <pre
                        ref={previewLogRef}
                        className="studio-term studio-scroll min-h-0 flex-1 overflow-auto px-4 py-3.5 font-mono text-[11px] leading-relaxed"
                      >
                        {(preview?.logs ?? []).length
                          ? preview!.logs.join("\n")
                          : "Dev server logs show here after Start."}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </aside>

      {/* Always-visible icon rail */}
      <nav
        className="studio-rail flex h-full w-12 shrink-0 flex-col items-center gap-1 border-l border-line/70 py-3"
        aria-label="Workspace tools"
      >
        {TABS.map((item) => {
          const active = openTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={item.title}
              aria-label={item.title}
              aria-pressed={active}
              onClick={() => toggle(item.id)}
              className={`grid h-10 w-10 place-items-center rounded-xl transition ${
                active
                  ? "bg-mint text-[var(--on-accent)]"
                  : "text-ink-soft hover:bg-surface-2 hover:text-ink"
              }`}
            >
              {item.id === "files" ? (
                <IconFiles active={active} />
              ) : item.id === "terminal" ? (
                <IconTerminal active={active} />
              ) : (
                <IconPreview active={active} />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
