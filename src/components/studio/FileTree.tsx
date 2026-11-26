"use client";

import type { FileNode } from "@/lib/types";

type Props = {
  tree: FileNode[];
  selectedPath: string | null;
  onSelect: (path: string) => void;
};

function FolderIcon({ open = true }: { open?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path
        d={
          open
            ? "M1.5 3.5h3l1 1.2h7v6.3a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V3.5z"
            : "M1.5 4h3.2L5.8 5.2H12.5v5.3a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V4z"
        }
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path
        d="M4 1.5h4.2L11.5 5v7a.8.8 0 0 1-.8.8H4A.8.8 0 0 1 3.2 12V2.3A.8.8 0 0 1 4 1.5Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M8.2 1.6V5h3.2" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function Node({
  node,
  depth,
  selectedPath,
  onSelect,
}: {
  node: FileNode;
  depth: number;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}) {
  const selected = selectedPath === node.path;

  if (node.type === "dir") {
    return (
      <div>
        <div
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-ink-soft"
          style={{ paddingLeft: 8 + depth * 14 }}
        >
          <span className="opacity-70">
            <FolderIcon />
          </span>
          <span className="font-medium text-ink">{node.name}</span>
        </div>
        {(node.children ?? []).map((child) => (
          <Node
            key={child.path}
            node={child}
            depth={depth + 1}
            selectedPath={selectedPath}
            onSelect={onSelect}
          />
        ))}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] transition ${
        selected
          ? "studio-active font-medium"
          : "text-ink-soft hover:bg-surface-2 hover:text-ink"
      }`}
      style={{ paddingLeft: 8 + depth * 14 }}
      onClick={() => onSelect(node.path)}
    >
      <span className={selected ? "opacity-80" : "opacity-55"}>
        <FileIcon />
      </span>
      <span className="truncate">{node.name}</span>
    </button>
  );
}

export function FileTree({ tree, selectedPath, onSelect }: Props) {
  if (!tree.length) {
    return (
      <p className="px-3 py-8 text-center text-sm text-ink-soft">
        No files yet. Ask the agent to build something.
      </p>
    );
  }

  return (
    <div className="space-y-0.5 px-1">
      {tree.map((node) => (
        <Node
          key={node.path}
          node={node}
          depth={0}
          selectedPath={selectedPath}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
