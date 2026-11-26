"use client";

import { useState } from "react";

type Props = {
  projectId: string;
  /** Local file:// URL to show / copy */
  fileUrl: string;
  relativePath?: string;
  label?: string;
  compact?: boolean;
  hosted?: boolean;
};

/**
 * Shows the local disk / file:// path.
 * Click opens the file with the OS default app (macOS `open`) —
 * browsers block file:// navigation from http://localhost.
 */
export function FileUrlBar({
  projectId,
  fileUrl,
  relativePath = "",
  label,
  compact = false,
  hosted = false,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [opening, setOpening] = useState(false);

  const displayPath = fileUrl.replace(/^file:\/\//, "");

  async function copy() {
    try {
      await navigator.clipboard.writeText(fileUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  }

  async function openLocal(e?: React.MouseEvent) {
    e?.preventDefault();
    if (hosted) {
      // Hosted: open via web site preview when possible
      const rel = relativePath || "index.html";
      const href = `/api/projects/${projectId}/site/${rel
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`;
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    setOpening(true);
    try {
      await fetch(`/api/projects/${projectId}/open`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: relativePath }),
      });
    } finally {
      setOpening(false);
    }
  }

  if (compact) {
    return (
      <div className="flex min-w-0 items-center gap-2">
        {label ? (
          <span className="shrink-0 text-xs text-ink-soft">{label}</span>
        ) : null}
        <button
          type="button"
          onClick={openLocal}
          disabled={opening}
          title="Open local path"
          className="group mono flex min-w-0 flex-1 items-center gap-2 truncate rounded-xl border border-line/70 bg-surface-2/80 px-3 py-2 text-left text-[12px] text-mint transition hover:border-mint/50 hover:bg-surface-2"
        >
          <span className="min-w-0 flex-1 truncate underline-offset-2 group-hover:underline">
            {displayPath}
          </span>
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-ink-soft group-hover:text-mint">
            {opening ? "…" : "Open ↗"}
          </span>
        </button>
        <button
          type="button"
          className="studio-chip shrink-0"
          onClick={copy}
          title="Copy file:// link"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line/80 bg-surface-2 px-3.5 py-2.5">
      {label ? (
        <div className="mb-1 text-[11px] font-medium text-ink-soft">{label}</div>
      ) : null}
      <button
        type="button"
        onClick={openLocal}
        className="mono block w-full break-all text-left text-[12px] leading-relaxed text-mint underline-offset-2 hover:underline"
        title="Open local path"
      >
        {fileUrl}
      </button>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          className="studio-chip studio-chip-strong"
          onClick={openLocal}
          disabled={opening}
        >
          {opening ? "Opening…" : "Open"}
        </button>
        <button type="button" className="studio-chip" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
