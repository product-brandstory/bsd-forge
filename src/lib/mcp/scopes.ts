/** Risk-based MCP API key scopes. Legacy bare `mcp` expands to all three. */
export const MCP_SCOPE_READ = "mcp:read";
export const MCP_SCOPE_WRITE = "mcp:write";
export const MCP_SCOPE_SPEND = "mcp:spend";

/** Pre-scope-era tokens and keys. Treated as full access. */
export const MCP_SCOPE_LEGACY = "mcp";

export const MCP_RISK_SCOPES = [
  MCP_SCOPE_READ,
  MCP_SCOPE_WRITE,
  MCP_SCOPE_SPEND,
] as const;

export type McpRiskScope = (typeof MCP_RISK_SCOPES)[number];

export const MCP_SCOPE_LABELS: Record<
  McpRiskScope,
  { title: string; description: string }
> = {
  [MCP_SCOPE_READ]: {
    title: "Read",
    description: "View account, credits, projects, files, and agent run status",
  },
  [MCP_SCOPE_WRITE]: {
    title: "Write",
    description: "Create projects and cancel agent runs",
  },
  [MCP_SCOPE_SPEND]: {
    title: "Spend credits",
    description: "Send messages to project agents (uses agent credits)",
  },
};

/** Expand a raw scope string (space-separated) into risk scopes. */
export function expandMcpScopes(
  raw: string | string[] | null | undefined,
): McpRiskScope[] {
  const parts = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(/\s+/).filter(Boolean)
      : [];

  if (parts.length === 0 || parts.includes(MCP_SCOPE_LEGACY)) {
    return [...MCP_RISK_SCOPES];
  }

  const set = new Set<McpRiskScope>();
  for (const part of parts) {
    if ((MCP_RISK_SCOPES as readonly string[]).includes(part)) {
      set.add(part as McpRiskScope);
    }
  }
  if (set.size > 0) set.add(MCP_SCOPE_READ);
  return MCP_RISK_SCOPES.filter((s) => set.has(s));
}

/** Normalize user-requested scopes for storage. */
export function normalizeRequestedScopes(
  raw: string | string[] | null | undefined,
  allowed: readonly McpRiskScope[] = MCP_RISK_SCOPES,
): string {
  const requested = expandMcpScopes(raw);
  const allowedSet = new Set(allowed);
  const granted = requested.filter((s) => allowedSet.has(s));
  const finalScopes = granted.length ? granted : [MCP_SCOPE_READ];
  return finalScopes.join(" ");
}

export function hasMcpScope(
  granted: string | string[] | null | undefined,
  needed: McpRiskScope,
): boolean {
  return expandMcpScopes(granted).includes(needed);
}

export function scopesMissingMessage(needed: McpRiskScope): string {
  const label = MCP_SCOPE_LABELS[needed].title.toLowerCase();
  return `This connection lacks ${label} permission. Create a new key with that scope.`;
}
