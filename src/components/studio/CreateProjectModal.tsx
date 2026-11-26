"use client";

import { useEffect, useId, useState } from "react";

type Props = {
  open: boolean;
  busy?: boolean;
  onClose: () => void;
  onCreate: (input: { name: string; description: string }) => Promise<void>;
};

export function CreateProjectModal({ open, busy, onClose, onCreate }: Props) {
  const titleId = useId();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName("");
    setDescription("");
    setError(null);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[color-mix(in_oklab,var(--mist)_72%,transparent)] p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div
        className="panel w-full max-w-lg p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="display text-3xl">
          New project
        </h2>
        <p className="mt-2 text-sm text-ink-soft">
          Creates a folder on your Desktop at{" "}
          <span className="mono text-xs">Desktop/Forge/&lt;name&gt;</span> and a
          dedicated agent for this project only.
        </p>

        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) {
              setError("Give it a name.");
              return;
            }
            setError(null);
            await onCreate({ name: name.trim(), description: description.trim() });
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Project name</span>
            <input
              className="field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Landing page, API service, …"
              autoFocus
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">
              Brief <span className="font-normal text-ink-soft">(optional)</span>
            </span>
            <textarea
              className="field min-h-[96px] resize-y"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What should this agent help you build?"
            />
          </label>

          {error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn btn-mint" disabled={busy}>
              {busy ? "Creating…" : "Create project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
