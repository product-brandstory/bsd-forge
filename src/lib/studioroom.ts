/**
 * #image capability — credentials + HTTP helpers.
 * Vendor details stay internal; product/MCP surface uses Forge #image only.
 *
 * Set in `.env` / `.env.local`:
 *   FORGE_IMAGE_API_KEY=...
 *   FORGE_IMAGE_API_KEYS=key1,key2   (optional failover)
 *   FORGE_IMAGE_API_BASE=...         (optional)
 *   FORGE_IMAGE_GENERATE_PATH=...    (optional)
 * Legacy STUDIOROOM_* env names still work as fallbacks.
 */

import {
  getStudioroomApiKey,
  getStudioroomApiKeys,
  isHttpFailoverStatus,
  studioroomKeysConfigured,
  withStudioroomApiKeyFailover,
} from "@/lib/api-key-pool";

export function studioroomApiKey() {
  return getStudioroomApiKey() || "";
}

export function studioroomConfigured() {
  return studioroomKeysConfigured();
}

export function studioroomMode(): "live" | "off" {
  return studioroomConfigured() ? "live" : "off";
}

export function studioroomApiBase() {
  return (
    process.env.FORGE_IMAGE_API_BASE?.trim().replace(/\/$/, "") ||
    process.env.STUDIOROOM_API_BASE?.trim().replace(/\/$/, "") ||
    "https://app.studioroom.ai"
  );
}

export function studioroomGeneratePath() {
  return (
    process.env.FORGE_IMAGE_GENERATE_PATH?.trim() ||
    process.env.STUDIOROOM_GENERATE_PATH?.trim() ||
    "/api/mcp"
  );
}

export function studioroomUsagePath() {
  return (
    process.env.FORGE_IMAGE_USAGE_PATH?.trim() ||
    process.env.STUDIOROOM_USAGE_PATH?.trim() ||
    "/api/mcp"
  );
}

function resolveUrl(path: string) {
  if (path.startsWith("http")) return path;
  return `${studioroomApiBase()}${path.startsWith("/") ? path : `/${path}`}`;
}

function usesMcp(path = studioroomGeneratePath()) {
  return /\/mcp\/?$/i.test(path) || path.toLowerCase() === "mcp";
}

type StudioroomFetchOptions = {
  method?: string;
  body?: unknown;
  path: string;
  headers?: Record<string, string>;
};

export async function studioroomFetch({
  path,
  method = "GET",
  body,
  headers = {},
}: StudioroomFetchOptions) {
  if (!getStudioroomApiKeys().length) {
    throw new Error("FORGE_IMAGE_API_KEY is not set");
  }

  const url = resolveUrl(path);

  return withStudioroomApiKeyFailover(async (key) => {
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        "X-API-Key": key,
        Accept: "application/json, text/event-stream",
        ...(body != null ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body != null ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });

    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = parseSseJson(text) ?? { raw: text };
    }

    if (!res.ok && isHttpFailoverStatus(res.status)) {
      const err = new Error(
        `Studioroom HTTP ${res.status}: ${text.slice(0, 180)}`,
      );
      (err as Error & { status: number }).status = res.status;
      throw err;
    }

    return { ok: res.ok, status: res.status, json, text, headers: res.headers };
  });
}

/** Parse first JSON-RPC payload from MCP streamable-HTTP SSE. */
function parseSseJson(text: string): unknown | null {
  const blocks = text.split(/\n\n+/);
  for (const block of blocks) {
    const dataLines = block
      .split("\n")
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim());
    if (!dataLines.length) continue;
    const payload = dataLines.join("\n");
    if (!payload || payload === "[DONE]") continue;
    try {
      return JSON.parse(payload);
    } catch {
      // continue
    }
  }
  // Some gateways return concatenated JSON objects
  const match = text.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
  return null;
}

async function mcpRpc(
  method: string,
  params: Record<string, unknown>,
  sessionId?: string | null,
) {
  const { ok, status, json, text, headers } = await studioroomFetch({
    path: studioroomGeneratePath(),
    method: "POST",
    headers: sessionId ? { "Mcp-Session-Id": sessionId } : {},
    body: {
      jsonrpc: "2.0",
      id: Date.now(),
      method,
      params,
    },
  });

  const nextSession =
    headers.get("mcp-session-id") ||
    headers.get("Mcp-Session-Id") ||
    sessionId ||
    null;

  if (!ok) {
    const message =
      (json as { error?: string; error_description?: string; message?: string } | null)
        ?.error_description ||
      (json as { error?: string } | null)?.error ||
      (json as { message?: string } | null)?.message ||
      text.slice(0, 240) ||
      `Studioroom MCP failed (${status})`;
    throw new Error(String(message));
  }

  const rpc = json as {
    result?: unknown;
    error?: { message?: string; code?: number };
  } | null;

  if (rpc?.error) {
    throw new Error(rpc.error.message || `MCP error ${rpc.error.code ?? ""}`);
  }

  return { result: rpc?.result, sessionId: nextSession, raw: json };
}

/**
 * Generate via Studioroom MCP tool `run_image_pack`.
 */
async function generateViaMcp(prompt: string) {
  let sessionId: string | null = null;

  try {
    const init = await mcpRpc("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "forge", version: "1.0.0" },
    });
    sessionId = init.sessionId;

    // Best-effort initialized notification (ignore failures)
    try {
      await studioroomFetch({
        path: studioroomGeneratePath(),
        method: "POST",
        headers: sessionId ? { "Mcp-Session-Id": sessionId } : {},
        body: {
          jsonrpc: "2.0",
          method: "notifications/initialized",
          params: {},
        },
      });
    } catch {
      // ignore
    }
  } catch {
    // Some deployments allow tools/call without a prior session
    sessionId = null;
  }

  const { result, raw } = await mcpRpc(
    "tools/call",
    {
      name: "run_image_pack",
      arguments: { prompt },
    },
    sessionId,
  );

  const url = extractImageUrl(result) || extractImageUrl(raw);
  if (!url) {
    throw new Error(
      "Studioroom MCP returned no image URL. Check API key permissions and credits.",
    );
  }

  return { url, raw: result ?? raw };
}

/**
 * Legacy REST generate (only if STUDIOROOM_GENERATE_PATH is not /api/mcp).
 */
async function generateViaRest(prompt: string) {
  const { ok, status, json, text } = await studioroomFetch({
    path: studioroomGeneratePath(),
    method: "POST",
    body: {
      prompt,
      brief: prompt,
      product_name: "Forge",
    },
  });

  if (!ok) {
    const message =
      (json as { error?: string; message?: string } | null)?.error ||
      (json as { message?: string } | null)?.message ||
      text.slice(0, 240) ||
      `Studioroom generate failed (${status})`;
    throw new Error(message);
  }

  const url = extractImageUrl(json);
  if (!url) {
    throw new Error(
      "Studioroom returned no image URL. Check STUDIOROOM_GENERATE_PATH matches your API.",
    );
  }

  return { url, raw: json };
}

/**
 * Ask Studioroom to generate an image.
 * Default: MCP `/api/mcp` → tool `run_image_pack`.
 */
export async function generateStudioroomImage(prompt: string) {
  if (usesMcp()) {
    return generateViaMcp(prompt);
  }
  return generateViaRest(prompt);
}

function extractImageUrl(json: unknown): string | null {
  if (!json || typeof json !== "object") return null;
  const obj = json as Record<string, unknown>;

  // MCP tools/call result shape: { content: [{ type, text }], structuredContent? }
  const structured = obj.structuredContent;
  if (structured && typeof structured === "object") {
    const fromStructured = extractImageUrl(structured);
    if (fromStructured) return fromStructured;
  }

  const content = obj.content;
  if (Array.isArray(content)) {
    for (const item of content) {
      if (!item || typeof item !== "object") continue;
      const block = item as Record<string, unknown>;
      if (typeof block.text === "string") {
        const fromText = extractUrlFromText(block.text);
        if (fromText) return fromText;
      }
      if (block.type === "image" && typeof block.data === "string") {
        // base64 image — not a URL; skip
      }
      if (typeof block.url === "string" && block.url) return block.url;
    }
  }

  for (const key of ["image_url", "url", "src", "download_url", "open_in_app"]) {
    if (typeof obj[key] === "string" && /^https?:\/\//.test(obj[key] as string)) {
      return obj[key] as string;
    }
  }

  const data = obj.data;
  if (data && typeof data === "object") {
    const nested = extractImageUrl(data);
    if (nested) return nested;
  }

  const images = obj.images;
  if (Array.isArray(images) && images[0]) {
    const first = images[0];
    if (typeof first === "string" && /^https?:\/\//.test(first)) return first;
    if (first && typeof first === "object") {
      const nested = extractImageUrl(first);
      if (nested) return nested;
    }
  }

  for (const key of ["link_line", "link_lines"]) {
    const val = obj[key];
    if (typeof val === "string") {
      const u = extractUrlFromText(val);
      if (u) return u;
    }
    if (Array.isArray(val)) {
      for (const line of val) {
        if (typeof line === "string") {
          const u = extractUrlFromText(line);
          if (u) return u;
        }
      }
    }
  }

  return null;
}

function extractUrlFromText(text: string): string | null {
  // Prefer media download links over canvas open links
  const media =
    text.match(/\((https?:\/\/[^)\s]*\/api\/mcp\/media\/[^)\s]*)\)/i) ||
    text.match(/(https?:\/\/[^\s)"']+\/api\/mcp\/media\/[^\s)"']+)/i);
  if (media?.[1]) return media[1];

  const md = text.match(/\((https?:\/\/[^)\s]+)\)/);
  if (md?.[1] && !/canvas\?/i.test(md[1])) return md[1];

  const any = text.match(/(https?:\/\/[^\s)"']+\.(?:png|jpe?g|webp|gif)(?:\?[^\s)"']*)?)/i);
  if (any?.[1]) return any[1];

  const fallback = text.match(/(https?:\/\/[^\s)"']+)/);
  return fallback?.[1] ?? null;
}

export async function downloadToBuffer(url: string) {
  const key = studioroomApiKey();
  const res = await fetch(url, {
    cache: "no-store",
    headers: key
      ? {
          Authorization: `Bearer ${key}`,
          "X-API-Key": key,
        }
      : undefined,
  });
  if (!res.ok) {
    throw new Error(`Could not download image (${res.status})`);
  }
  const mime = res.headers.get("content-type") || "image/jpeg";
  const buf = Buffer.from(await res.arrayBuffer());
  return { buf, mime };
}

export function extensionForMime(mime: string) {
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("gif")) return "gif";
  return "jpg";
}
