"use client";

import { useMemo, useState } from "react";
import {
  MCP_RISK_SCOPES,
  MCP_SCOPE_LABELS,
  expandMcpScopes,
  type McpRiskScope,
} from "@/lib/mcp/scopes";
import { ForgeLogo } from "@/components/studio/ForgeLogo";

type Props = {
  clientId: string;
  clientName: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  state: string;
  scope: string;
  resource: string;
  userEmail: string;
  orgId: string;
  orgName: string;
  logoUri?: string | null;
};

function buildAccessDeniedUrl(redirectUri: string, state: string): string | null {
  try {
    const target = new URL(redirectUri);
    target.searchParams.set("error", "access_denied");
    target.searchParams.set(
      "error_description",
      "The user denied the request.",
    );
    if (state) target.searchParams.set("state", state);
    return target.toString();
  } catch {
    return null;
  }
}

export function McpOAuthConsent({
  clientId,
  clientName,
  redirectUri,
  codeChallenge,
  codeChallengeMethod,
  state,
  scope,
  resource,
  userEmail,
  orgId,
  orgName,
  logoUri,
}: Props) {
  const appLabel = clientName.trim() || "This app";
  const cancelHref = buildAccessDeniedUrl(redirectUri, state) ?? "/settings/mcp";
  const requestedScopes = useMemo(() => expandMcpScopes(scope), [scope]);
  const [selectedScopes, setSelectedScopes] =
    useState<McpRiskScope[]>(requestedScopes);
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  function toggleScope(scopeKey: McpRiskScope) {
    setSelectedScopes((prev) => {
      if (scopeKey === "mcp:read") {
        return prev.includes(scopeKey) ? prev : [...prev, scopeKey];
      }
      if (prev.includes(scopeKey)) return prev.filter((s) => s !== scopeKey);
      return [...prev, scopeKey];
    });
  }

  async function handleApprove(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (approving) return;
    setApproving(true);
    setApproveError(null);
    try {
      const form = new FormData(e.currentTarget);
      form.delete("scope");
      for (const s of selectedScopes) form.append("scope", s);
      form.set("organization_id", orgId);

      const res = await fetch("/api/oauth/approve", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: form,
        credentials: "same-origin",
      });
      const data = (await res.json().catch(() => ({}))) as {
        redirect_url?: string;
        error?: string;
      };
      if (!res.ok || !data.redirect_url) {
        throw new Error(
          res.status === 401
            ? "Your session expired. Sign in again and retry."
            : data.error || "Could not connect. Please try again.",
        );
      }
      window.location.assign(data.redirect_url);
    } catch (err) {
      setApproveError(
        err instanceof Error ? err.message : "Could not connect. Please try again.",
      );
      setApproving(false);
    }
  }

  return (
    <div className="studio-shell grid min-h-dvh place-items-center px-6 py-10">
      <form
        onSubmit={(e) => void handleApprove(e)}
        className="w-full max-w-md space-y-5 rounded-3xl border border-line bg-surface p-8 shadow-[var(--shadow)]"
      >
        <div className="flex items-center justify-between gap-3">
          <ForgeLogo href="" showStudio />
          {logoUri ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUri}
              alt=""
              width={28}
              height={28}
              className="h-7 w-7 rounded-md object-contain"
            />
          ) : null}
        </div>

        <div>
          <h1 className="text-xl font-semibold text-ink">
            Connect {appLabel}
          </h1>
          <p className="mt-2 text-sm text-ink-soft">
            Signed in as <span className="text-ink">{userEmail}</span>. Allow
            access to workspace <span className="text-ink">{orgName}</span>.
          </p>
        </div>

        <input type="hidden" name="client_id" value={clientId} />
        <input type="hidden" name="redirect_uri" value={redirectUri} />
        <input type="hidden" name="code_challenge" value={codeChallenge} />
        <input
          type="hidden"
          name="code_challenge_method"
          value={codeChallengeMethod}
        />
        <input type="hidden" name="state" value={state} />
        <input type="hidden" name="resource" value={resource} />

        <div className="space-y-2">
          <div className="text-sm font-medium text-ink">Permissions</div>
          {MCP_RISK_SCOPES.map((s) => (
            <label
              key={s}
              className="flex cursor-pointer items-start gap-3 text-sm text-ink"
            >
              <input
                type="checkbox"
                className="mt-1"
                checked={selectedScopes.includes(s)}
                disabled={s === "mcp:read"}
                onChange={() => toggleScope(s)}
              />
              <span>
                <span className="font-medium">{MCP_SCOPE_LABELS[s].title}</span>
                <span className="block text-ink-soft">
                  {MCP_SCOPE_LABELS[s].description}
                </span>
              </span>
            </label>
          ))}
        </div>

        {approveError ? (
          <p className="text-sm text-danger" role="alert">
            {approveError}
          </p>
        ) : null}

        <div className="flex gap-3">
          <a href={cancelHref} className="btn btn-ghost flex-1 text-center">
            Cancel
          </a>
          <button
            type="submit"
            className="btn btn-primary flex-1"
            disabled={approving}
          >
            {approving ? "Connecting…" : "Allow"}
          </button>
        </div>
      </form>
    </div>
  );
}
