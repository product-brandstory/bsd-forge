"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Project } from "@/lib/types";

type Props = {
  project: Project;
  active: boolean;
  busy?: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function ProjectListItem({
  project,
  active,
  busy = false,
  onSelect,
  onEdit,
  onDelete,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLLIElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!menuOpen) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setMenuOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <li ref={rootRef} className="group relative">
      <button
        type="button"
        onClick={onSelect}
        aria-busy={busy}
        className={
          active
            ? "studio-projects-item studio-projects-active"
            : "studio-projects-item"
        }
      >
        <div className="studio-projects-row">
          {busy ? (
            <span
              className="studio-projects-spinner"
              title="Agent running"
              aria-label="Agent running"
            />
          ) : (
            <span className="studio-projects-spinner-slot" aria-hidden />
          )}
          <div className="studio-projects-copy min-w-0 flex-1">
            <div className="studio-projects-name">{project.name}</div>
            <div className="studio-projects-meta">
              {busy
                ? "Agent running…"
                : project.description || "Untitled brief"}
            </div>
          </div>
        </div>
      </button>

      <button
        type="button"
        title="Project actions"
        aria-label={`Actions for ${project.name}`}
        aria-expanded={menuOpen}
        aria-controls={menuId}
        className="studio-projects-menu-btn"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((v) => !v);
        }}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
          <circle cx="7" cy="2.75" r="1.15" fill="currentColor" />
          <circle cx="7" cy="7" r="1.15" fill="currentColor" />
          <circle cx="7" cy="11.25" r="1.15" fill="currentColor" />
        </svg>
      </button>

      {menuOpen ? (
        <div id={menuId} className="project-action-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            className="project-action-item"
            onClick={() => {
              setMenuOpen(false);
              onEdit();
            }}
          >
            <IconEdit />
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            className="project-action-item"
            onClick={() => {
              setMenuOpen(false);
              onEdit();
            }}
          >
            <IconUpdate />
            Update
          </button>
          <button
            type="button"
            role="menuitem"
            className="project-action-item project-action-danger"
            onClick={() => {
              setMenuOpen(false);
              onDelete();
            }}
          >
            <IconTrash />
            Delete
          </button>
        </div>
      ) : null}
    </li>
  );
}

function IconEdit() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path
        d="M8.2 3.2l2.6 2.6M2.5 11.5l.7-3.2L9.5 2l2.5 2.5-6.3 6.3-3.2.7z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconUpdate() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path
        d="M11.5 7A4.5 4.5 0 1 1 9.2 3.1M11.5 3v2.4H9.1"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconTrash() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path
        d="M2.5 3.5h9M5.5 3.5V2.5h3v1M4 3.5l.5 8h5l.5-8"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
