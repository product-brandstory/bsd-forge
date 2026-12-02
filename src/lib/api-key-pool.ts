/**
 * Stack multiple Cursor / Forge capability API keys and fail over when one dies.
 *
 * Env (comma or newline separated; single-key vars still work):
 *   CURSOR_API_KEY=...
 *   CURSOR_API_KEYS=key1,key2,key3
 *   FORGE_IMAGE_API_KEY=...          (#image)
 *   FORGE_IMAGE_API_KEYS=key1,key2
 *   STUDIOROOM_API_KEY=...           (legacy alias for #image)
 */

function parseApiKeys(...envNames: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const name of envNames) {
    const raw = process.env[name]?.trim() || "";
    if (!raw) continue;
    for (const part of raw.split(/[\n,]+/)) {
      const key = part.trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

declare global {
  // eslint-disable-next-line no-var
  var __forgeCursorKeyIndex: number | undefined;
  // eslint-disable-next-line no-var
  var __forgeStudioroomKeyIndex: number | undefined;
}

function logRotate(
  pool: "cursor" | "studioroom",
  index: number,
  total: number,
  reason: string,
) {
  console.info(
    JSON.stringify({
      event: "api_key_failover",
      pool,
      index,
      total,
      reason: reason.slice(0, 200),
      ts: new Date().toISOString(),
    }),
  );
}

/** Auth / quota / rate-limit style failures → try next key. */
export function isApiKeyFailoverError(err: unknown): boolean {
  if (err && typeof err === "object" && "status" in err) {
    const status = Number((err as { status?: number }).status);
    if ([401, 403, 402, 429, 503].includes(status)) return true;
  }

  const message = err instanceof Error ? err.message : String(err ?? "");
  return (
    /unauthorized|forbidden|invalid.?api.?key|api.?key.*(invalid|expired|revoked)|authentication|not.?authenticated|quota|rate.?limit|too many requests|insufficient.?credits|payment.?required|402|401|403|429/i.test(
      message,
    )
  );
}

export function isHttpFailoverStatus(status: number): boolean {
  return [401, 403, 402, 429, 503].includes(status);
}

// —— Cursor ——

export function getCursorApiKeys(): string[] {
  return parseApiKeys("CURSOR_API_KEYS", "CURSOR_API_KEY");
}

export function cursorConfigured(): boolean {
  return getCursorApiKeys().length > 0;
}

export function getCursorApiKey(): string | null {
  const keys = getCursorApiKeys();
  if (!keys.length) return null;
  const index = (globalThis.__forgeCursorKeyIndex ?? 0) % keys.length;
  return keys[index]!;
}

export function rotateCursorApiKey(reason: string): string | null {
  const keys = getCursorApiKeys();
  if (!keys.length) return null;
  if (keys.length === 1) return keys[0]!;
  const next = ((globalThis.__forgeCursorKeyIndex ?? 0) + 1) % keys.length;
  globalThis.__forgeCursorKeyIndex = next;
  logRotate("cursor", next, keys.length, reason);
  return keys[next]!;
}

export function markCursorApiKeyOk(apiKey: string) {
  const keys = getCursorApiKeys();
  const index = keys.indexOf(apiKey);
  if (index >= 0) globalThis.__forgeCursorKeyIndex = index;
}

/**
 * Run `fn` with the current Cursor key; on failover errors, rotate and retry
 * remaining keys.
 */
export async function withCursorApiKeyFailover<T>(
  fn: (apiKey: string) => Promise<T>,
): Promise<T> {
  const keys = getCursorApiKeys();
  if (!keys.length) {
    throw new Error("CURSOR_API_KEY is not set");
  }

  const start = (globalThis.__forgeCursorKeyIndex ?? 0) % keys.length;
  let lastErr: unknown;

  for (let attempt = 0; attempt < keys.length; attempt++) {
    const index = (start + attempt) % keys.length;
    const apiKey = keys[index]!;
    try {
      const result = await fn(apiKey);
      globalThis.__forgeCursorKeyIndex = index;
      return result;
    } catch (err) {
      lastErr = err;
      const canRotate =
        attempt < keys.length - 1 && isApiKeyFailoverError(err);
      if (!canRotate) throw err;
      globalThis.__forgeCursorKeyIndex = (index + 1) % keys.length;
      logRotate(
        "cursor",
        globalThis.__forgeCursorKeyIndex,
        keys.length,
        err instanceof Error ? err.message : "cursor_key_failed",
      );
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error("All Cursor API keys failed");
}

// —— Studioroom ——

export function getStudioroomApiKeys(): string[] {
  return parseApiKeys(
    "FORGE_IMAGE_API_KEYS",
    "FORGE_IMAGE_API_KEY",
    "STUDIOROOM_API_KEYS",
    "STUDIOROOM_API_KEY",
  );
}

export function studioroomKeysConfigured(): boolean {
  return getStudioroomApiKeys().length > 0;
}

export function getStudioroomApiKey(): string | null {
  const keys = getStudioroomApiKeys();
  if (!keys.length) return null;
  const index = (globalThis.__forgeStudioroomKeyIndex ?? 0) % keys.length;
  return keys[index]!;
}

export function rotateStudioroomApiKey(reason: string): string | null {
  const keys = getStudioroomApiKeys();
  if (!keys.length) return null;
  if (keys.length === 1) return keys[0]!;
  const next = ((globalThis.__forgeStudioroomKeyIndex ?? 0) + 1) % keys.length;
  globalThis.__forgeStudioroomKeyIndex = next;
  logRotate("studioroom", next, keys.length, reason);
  return keys[next]!;
}

export async function withStudioroomApiKeyFailover<T>(
  fn: (apiKey: string) => Promise<T>,
): Promise<T> {
  const keys = getStudioroomApiKeys();
  if (!keys.length) {
    throw new Error("FORGE_IMAGE_API_KEY is not set");
  }

  const start = (globalThis.__forgeStudioroomKeyIndex ?? 0) % keys.length;
  let lastErr: unknown;

  for (let attempt = 0; attempt < keys.length; attempt++) {
    const index = (start + attempt) % keys.length;
    const apiKey = keys[index]!;
    try {
      const result = await fn(apiKey);
      globalThis.__forgeStudioroomKeyIndex = index;
      return result;
    } catch (err) {
      lastErr = err;
      const canRotate =
        attempt < keys.length - 1 && isApiKeyFailoverError(err);
      if (!canRotate) throw err;
      globalThis.__forgeStudioroomKeyIndex = (index + 1) % keys.length;
      logRotate(
        "studioroom",
        globalThis.__forgeStudioroomKeyIndex,
        keys.length,
        err instanceof Error ? err.message : "studioroom_key_failed",
      );
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error("All Studioroom API keys failed");
}
