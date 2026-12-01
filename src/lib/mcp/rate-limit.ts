/**
 * Best-effort per-key sliding window (per server instance).
 * Env: MCP_RATE_LIMIT_PER_MIN (default 60).
 */
const buckets = new Map<string, number[]>();

function limitPerMin(): number {
  const n = Number(process.env.MCP_RATE_LIMIT_PER_MIN);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 60;
}

function windowMs(): number {
  return 60_000;
}

/** Returns error message when over limit; null when allowed. */
export function checkMcpRateLimit(keyId: string): string | null {
  const now = Date.now();
  const cutoff = now - windowMs();
  const prev = buckets.get(keyId) ?? [];
  const recent = prev.filter((t) => t > cutoff);
  const max = limitPerMin();
  if (recent.length >= max) {
    buckets.set(keyId, recent);
    return `Rate limit: max ${max} MCP requests per minute for this key. Retry shortly.`;
  }
  recent.push(now);
  buckets.set(keyId, recent);
  return null;
}

/** Structured audit line for MCP tool calls. */
export function logMcpToolCall(options: {
  tool: string;
  keyId: string;
  userId: string;
  ok: boolean;
  ms?: number;
  error?: string;
}): void {
  console.info(
    JSON.stringify({
      event: "mcp_tool",
      tool: options.tool,
      key_id: options.keyId,
      user_id: options.userId,
      ok: options.ok,
      ms: options.ms ?? null,
      error: options.error ?? null,
      ts: new Date().toISOString(),
    }),
  );
}
