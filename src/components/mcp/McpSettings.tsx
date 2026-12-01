"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getDesktopConnectHosts,
  getWebChatHosts,
  getWorkAppHosts,
  type McpConnectHost,
  type McpConnectHostId,
} from "@/lib/mcp/connect-hosts";
import { McpHostIcon } from "@/components/mcp/McpHostIcon";

type PublicKey = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  orgId: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
};

type Props = {
  mcpUrl: string;
};

type ConnectMode = "web" | "work" | "desktop";
type CopiedField = "secret" | "endpoint" | "snippet" | null;

const WEB_CHAT_HOSTS = getWebChatHosts();
const WORK_APP_HOSTS = getWorkAppHosts();
const DESKTOP_HOSTS = getDesktopConnectHosts();

function oauthConnectSteps(host: McpConnectHost): string[] {
  return [
    `In ${host.name}: ${host.where}`,
    'Click "Add connector" or "Add custom server".',
    "Paste the Forge link when it asks for a server URL.",
    "Sign in to Forge when your browser opens, then click Allow.",
    `Back in ${host.name}, try: "List my projects" or "Show my credits."`,
  ];
}

export function McpSettings({ mcpUrl }: Props) {
  const [keys, setKeys] = useState<PublicKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<CopiedField>(null);
  const [mode, setMode] = useState<ConnectMode>("web");
  const [webApp, setWebApp] = useState<McpConnectHostId>("claude-ai");
  const [workApp, setWorkApp] = useState<McpConnectHostId>("slack");
  const [desktopApp, setDesktopApp] = useState<McpConnectHostId>("claude-desktop");
  const [keysOpen, setKeysOpen] = useState(false);

  const endpoint = mcpUrl;
  const isHttps = /^https:\/\//i.test(endpoint);

  const hostId =
    mode === "web" ? webApp : mode === "work" ? workApp : desktopApp;
  const host = useMemo(() => {
    const list =
      mode === "web"
        ? WEB_CHAT_HOSTS
        : mode === "work"
          ? WORK_APP_HOSTS
          : DESKTOP_HOSTS;
    return list.find((h) => h.id === hostId) ?? list[0]!;
  }, [mode, hostId]);

  const hostSnippet = useMemo(
    () => host.build(endpoint).replaceAll("PASTE_YOUR_KEY_HERE", secret || "PASTE_YOUR_KEY_HERE"),
    [host, endpoint, secret],
  );

  const oauthHost =
    mode === "web"
      ? (WEB_CHAT_HOSTS.find((h) => h.id === webApp) ?? WEB_CHAT_HOSTS[0]!)
      : mode === "work"
        ? (WORK_APP_HOSTS.find((h) => h.id === workApp) ?? WORK_APP_HOSTS[0]!)
        : null;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mcp/keys");
      const data = (await res.json().catch(() => null)) as {
        keys?: PublicKey[];
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error || "Could not load keys");
      setKeys(data?.keys ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load keys");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (mode === "desktop") {
      setName((prev) => (prev.trim() ? prev : host.name));
    }
  }, [mode, host.name]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setError(null);
    setSecret(null);
    try {
      const res = await fetch("/api/mcp/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || host.name,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        secret?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.secret) {
        throw new Error(data?.error || "Could not create key");
      }
      setSecret(data.secret);
      setName("");
      setKeysOpen(true);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create key");
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    if (!window.confirm("Revoke this key? Apps using it will stop working.")) {
      return;
    }
    setError(null);
    try {
      const res = await fetch(`/api/mcp/keys/${id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) throw new Error(data?.error || "Could not revoke key");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke key");
    }
  }

  async function copyText(value: string, field: CopiedField) {
    await navigator.clipboard.writeText(value);
    setCopied(field);
    window.setTimeout(() => setCopied(null), 1600);
  }

  const active = keys.filter((k) => !k.revokedAt);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">
          Connect Forge anywhere
        </h1>
        <p className="max-w-2xl text-[0.95rem] leading-relaxed text-ink-soft">
          Use AI chat, work apps like Slack, or desktop tools. Ask about
          projects and credits — scoped to your workspace.
        </p>
      </header>

      <ModeToggle mode={mode} onChange={setMode} />

      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {mode === "web" || mode === "work" ? (
        <div className="panel space-y-6 p-5 sm:p-6">
          <section>
            <p className="text-sm font-medium text-ink">Step 1 — Which app?</p>
            <p className="mt-1 text-sm text-ink-soft">
              {mode === "web"
                ? "Same link for all — pick the chat app you use."
                : "Work tools — Slack, Copilot, automation, and more."}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(mode === "web" ? WEB_CHAT_HOSTS : WORK_APP_HOSTS).map((app) => (
                <AppButton
                  key={app.id}
                  id={app.id}
                  label={app.name}
                  active={mode === "web" ? webApp === app.id : workApp === app.id}
                  onClick={() =>
                    mode === "web" ? setWebApp(app.id) : setWorkApp(app.id)
                  }
                />
              ))}
            </div>
          </section>

          <section>
            <p className="text-sm font-medium text-ink">Step 2 — Copy this link</p>
            <p className="mt-1 text-sm text-ink-soft">
              Paste it inside {oauthHost!.name}. No password or key needed.
            </p>
            {!isHttps ? (
              <p
                className="mt-3 rounded-xl border border-[var(--mint)] bg-[var(--glow-a)] px-3 py-2.5 text-sm text-ink"
                role="status"
              >
                Chat apps need a public HTTPS URL. Localhost will not work —
                deploy Forge or use a tunnel, then set{" "}
                <code className="font-mono text-xs">FORGE_PUBLIC_ORIGIN</code>.
              </p>
            ) : null}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <code className="min-w-0 flex-1 break-all rounded-xl border border-line bg-surface-2 px-3 py-3 font-mono text-sm text-ink">
                {endpoint}
              </code>
              <button
                type="button"
                className="btn btn-primary shrink-0"
                onClick={() => void copyText(endpoint, "endpoint")}
              >
                {copied === "endpoint" ? "Copied!" : "Copy link"}
              </button>
            </div>
          </section>

          <section>
            <p className="text-sm font-medium text-ink">
              Step 3 — Connect in {oauthHost!.name}
            </p>
            <ol className="mt-3 space-y-2.5">
              {oauthConnectSteps(oauthHost!).map((step, i) => (
                <li
                  key={step}
                  className="flex gap-3 text-sm leading-relaxed text-ink-soft"
                >
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-ink">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
            {oauthHost!.note ? (
              <p className="mt-3 rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-sm text-ink-soft">
                {oauthHost!.note}
              </p>
            ) : null}
          </section>
        </div>
      ) : (
        <div className="panel space-y-6 p-5 sm:p-6">
          <section>
            <p className="text-sm font-medium text-ink">Step 1 — Which app?</p>
            <p className="mt-1 text-sm text-ink-soft">
              Desktop and coding tools need a one-time setup with an API key.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {DESKTOP_HOSTS.map((app) => (
                <AppButton
                  key={app.id}
                  id={app.id}
                  label={app.name}
                  active={desktopApp === app.id}
                  onClick={() => {
                    setDesktopApp(app.id);
                    setName(app.name);
                    setSecret(null);
                  }}
                />
              ))}
            </div>
          </section>

          <section>
            <p className="text-sm font-medium text-ink">
              Step 2 — Create an API key
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              Shown once. Paste it into the config below.
            </p>

            {secret ? (
              <div
                className="mt-3 rounded-xl border border-[var(--mint)] bg-[var(--glow-a)] px-4 py-4"
                role="status"
              >
                <p className="text-sm font-semibold text-ink">
                  Copy your key now
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <code className="min-w-0 flex-1 break-all rounded-lg border border-line bg-surface px-3 py-2 font-mono text-sm text-ink">
                    {secret}
                  </code>
                  <button
                    type="button"
                    className="btn btn-primary shrink-0"
                    onClick={() => void copyText(secret, "secret")}
                  >
                    {copied === "secret" ? "Copied" : "Copy key"}
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleCreate(e)}
                className="mt-3 flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="text"
                  className="field h-11 flex-1"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={`Label (e.g. ${host.name})`}
                  maxLength={60}
                />
                <button
                  type="submit"
                  className="btn btn-primary shrink-0"
                  disabled={creating || active.length >= 10}
                >
                  {creating ? "Creating…" : "Create key"}
                </button>
              </form>
            )}
          </section>

          <section>
            <p className="text-sm font-medium text-ink">
              Step 3 — Add to {host.name}
            </p>
            <p className="mt-1 text-sm text-ink-soft">{host.where}</p>

            <details className="group mt-3 rounded-xl border border-line bg-surface-2">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
                <span>Show config to copy</span>
                <span className="text-ink-soft transition group-open:rotate-180">
                  ▾
                </span>
              </summary>
              <div className="border-t border-line px-4 py-3">
                <div className="mb-2 flex justify-end">
                  <button
                    type="button"
                    className="btn btn-ghost !px-3 !py-2 text-sm"
                    onClick={() => void copyText(hostSnippet, "snippet")}
                  >
                    {copied === "snippet" ? "Copied" : "Copy config"}
                  </button>
                </div>
                <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-ink">
                  {hostSnippet}
                </pre>
                <p className="mt-3 text-sm text-ink-soft">
                  Replace{" "}
                  <code className="rounded bg-surface px-1 py-0.5 font-mono text-xs text-ink">
                    PASTE_YOUR_KEY_HERE
                  </code>{" "}
                  with the key you created (already filled if you just created
                  one). Restart the app when done.
                </p>
              </div>
            </details>

            {host.note ? (
              <p className="mt-2 text-sm text-ink-soft">{host.note}</p>
            ) : null}
          </section>
        </div>
      )}

      {mode === "desktop" ? (
        <details
          open={keysOpen}
          onToggle={(e) => setKeysOpen((e.target as HTMLDetailsElement).open)}
          className="group panel"
        >
          <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">Your API keys</p>
              <p className="text-sm text-ink-soft">
                {active.length === 0
                  ? "None yet"
                  : `${active.length} active · revoke anytime`}
              </p>
            </div>
            <span className="text-ink-soft transition group-open:rotate-180">
              ▾
            </span>
          </summary>
          <div className="border-t border-line px-5 py-4">
            {loading ? (
              <p className="py-2 text-sm text-ink-soft">Loading…</p>
            ) : active.length === 0 ? (
              <p className="py-2 text-sm text-ink-soft">
                Create a key above to connect a desktop app.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-line">
                {active.map((k) => (
                  <li
                    key={k.id}
                    className="flex items-center justify-between gap-3 bg-surface px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">
                        {k.name}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-xs text-ink-soft">
                        {k.keyPrefix}…
                        {k.expiresAt
                          ? ` · expires ${new Date(k.expiresAt).toLocaleDateString()}`
                          : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost !px-3 !py-2 text-sm text-danger"
                      onClick={() => void handleRevoke(k.id)}
                    >
                      Revoke
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </details>
      ) : null}

      <p className="text-sm leading-relaxed text-ink-soft">
        <span className="font-medium text-ink">Tip:</span> After connecting,
        ask for projects, credits, or to start an agent run. Data stays
        workspace-scoped.
      </p>
    </div>
  );
}

function ModeToggle({
  mode,
  onChange,
}: {
  mode: ConnectMode;
  onChange: (mode: ConnectMode) => void;
}) {
  return (
    <div
      className="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1"
      role="tablist"
      aria-label="Connection type"
    >
      <ModeTab
        active={mode === "web"}
        onClick={() => onChange("web")}
        title="Claude.ai, ChatGPT, Grok, …"
      >
        AI chat
      </ModeTab>
      <ModeTab
        active={mode === "work"}
        onClick={() => onChange("work")}
        title="Slack, Microsoft Copilot, Raycast, …"
      >
        Work apps
      </ModeTab>
      <ModeTab
        active={mode === "desktop"}
        onClick={() => onChange("desktop")}
        title="Claude Desktop, Cursor, VS Code, …"
      >
        Desktop & code
      </ModeTab>
    </div>
  );
}

function ModeTab({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      title={title}
      onClick={onClick}
      className={[
        "cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition",
        active
          ? "bg-[var(--mint)] text-[var(--on-accent)]"
          : "text-ink-soft hover:text-ink",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function AppButton({
  id,
  label,
  active,
  onClick,
}: {
  id: McpConnectHostId;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "flex !h-auto w-full !flex-col !items-center gap-2 rounded-xl border px-3 py-3.5 text-center transition",
        active
          ? "border-[var(--mint)] bg-[var(--glow-a)]"
          : "border-line bg-surface hover:bg-surface-2",
      ].join(" ")}
    >
      <span
        className={[
          "flex h-11 w-11 items-center justify-center rounded-xl border bg-white",
          active ? "border-[var(--mint)] shadow-sm" : "border-line",
        ].join(" ")}
      >
        <McpHostIcon id={id} />
      </span>
      <span
        className={[
          "text-sm font-medium leading-tight",
          active ? "text-ink" : "text-ink-soft",
        ].join(" ")}
      >
        {label}
      </span>
    </button>
  );
}
