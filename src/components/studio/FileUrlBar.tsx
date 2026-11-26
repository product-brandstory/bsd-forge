"use client";

import { useEffect, useMemo, useState } from "react";

export type PageLink = {
  path: string;
  fileUrl: string;
  label?: string;
};

type Props = {
  projectId: string;
  /** All HTML pages in the project (dropdown). */
  pages?: PageLink[];
  /** Fallback single URL when pages list is empty. */
  fileUrl?: string;
  relativePath?: string;
  label?: string;
  compact?: boolean;
  hosted?: boolean;
  /** Fires when the selected page changes (for preview iframe sync). */
  onSelect?: (page: PageLink) => void;
};

/**
 * Page picker: dropdown of HTML pages + Open / Copy.
 * Hosted mode opens via /api/projects/:id/site/...
 * Local mode uses OS open via /api/projects/:id/open.
 */
export function FileUrlBar({
  projectId,
  pages = [],
  fileUrl: fallbackFileUrl = "",
  relativePath = "",
  label,
  compact = false,
  hosted = false,
  onSelect,
}: Props) {
  const options = useMemo(() => {
    if (pages.length) return pages;
    if (fallbackFileUrl || relativePath) {
      return [
        {
          path: relativePath || "index.html",
          fileUrl: fallbackFileUrl,
          label: relativePath || "Workspace",
        },
      ];
    }
    return [];
  }, [pages, fallbackFileUrl, relativePath]);

  const [selectedPath, setSelectedPath] = useState(options[0]?.path ?? "");
  const [copied, setCopied] = useState(false);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (!options.length) {
      setSelectedPath("");
      return;
    }
    if (!options.some((p) => p.path === selectedPath)) {
      const next = options[0]!.path;
      setSelectedPath(next);
      onSelect?.(options[0]!);
    }
  }, [options, selectedPath, onSelect]);

  const selected =
    options.find((p) => p.path === selectedPath) ?? options[0] ?? null;

  function choosePath(path: string) {
    setSelectedPath(path);
    const page = options.find((p) => p.path === path);
    if (page) onSelect?.(page);
  }

  async function copy() {
    if (!selected) return;
    const value = hosted
      ? absoluteSiteHref(projectId, selected.path)
      : selected.fileUrl || selected.path;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  }

  async function openSelected(e?: React.MouseEvent) {
    e?.preventDefault();
    if (!selected) return;
    setOpening(true);
    try {
      if (hosted) {
        window.open(
          absoluteSiteHref(projectId, selected.path),
          "_blank",
          "noopener,noreferrer",
        );
        return;
      }
      await fetch(`/api/projects/${projectId}/open`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: selected.path }),
      });
    } finally {
      setOpening(false);
    }
  }

  if (!options.length) {
    return (
      <div className="rounded-xl border border-dashed border-line/70 px-3 py-2 text-xs text-ink-soft">
        No HTML pages yet — ask the agent to build a page.
      </div>
    );
  }

  return (
    <div
      className={
        compact
          ? "min-w-0"
          : "rounded-2xl border border-line/80 bg-surface-2 px-3.5 py-2.5"
      }
    >
      {label ? (
        <div
          className={
            compact
              ? "mb-1.5 text-[11px] font-medium text-ink-soft"
              : "mb-1 text-[11px] font-medium text-ink-soft"
          }
        >
          {label}
        </div>
      ) : null}

      <div className="flex min-w-0 items-center gap-2">
        <label className="relative block min-h-8 min-w-0 flex-1">
          <span className="sr-only">Select page</span>
          <select
            className="mono box-border h-8 w-full min-w-0 cursor-pointer appearance-none rounded-full border border-[color:var(--glass-border)] bg-[color:var(--glass-strong)] py-0 pl-3 pr-8 text-[12px] leading-8 text-ink outline-none"
            value={selected?.path ?? ""}
            onChange={(e) => choosePath(e.target.value)}
            title="Select a page to open"
          >
            {options.map((page) => (
              <option key={page.path} value={page.path}>
                {page.label || page.path}
              </option>
            ))}
          </select>
        </label>

        <div className="flex h-8 shrink-0 items-center gap-1.5">
          <button
            type="button"
            className="studio-chip studio-chip-strong box-border h-8 px-3"
            onClick={openSelected}
            disabled={opening || !selected}
            title={hosted ? "Open in browser" : "Open locally"}
          >
            {opening ? "…" : "Open ↗"}
          </button>
          <button
            type="button"
            className="studio-chip box-border h-8 px-3"
            onClick={copy}
            disabled={!selected}
            title={hosted ? "Copy page URL" : "Copy file:// link"}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
    </div>
  );
}

function siteHref(projectId: string, relativePath: string) {
  const rel = relativePath || "index.html";
  return `/api/projects/${projectId}/site/${rel
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/")}`;
}

/** Full URL so Copy/paste never becomes file:///api/... */
function absoluteSiteHref(projectId: string, relativePath: string) {
  const path = siteHref(projectId, relativePath);
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}
