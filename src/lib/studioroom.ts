/**
 * Studioroom credentials + HTTP helpers (same pattern as CURSOR_API_KEY).
 *
 * Set in `.env.local`:
 *   STUDIOROOM_API_KEY=...
 *   STUDIOROOM_API_BASE=https://app.studioroom.ai   (optional)
 */

export function studioroomApiKey() {
  return process.env.STUDIOROOM_API_KEY?.trim() || "";
}

export function studioroomConfigured() {
  return Boolean(studioroomApiKey());
}

export function studioroomMode(): "live" | "off" {
  return studioroomConfigured() ? "live" : "off";
}

export function studioroomApiBase() {
  return (
    process.env.STUDIOROOM_API_BASE?.trim().replace(/\/$/, "") ||
    "https://app.studioroom.ai"
  );
}

export function studioroomGeneratePath() {
  return (
    process.env.STUDIOROOM_GENERATE_PATH?.trim() || "/api/v1/images/generate"
  );
}

export function studioroomUsagePath() {
  return process.env.STUDIOROOM_USAGE_PATH?.trim() || "/api/v1/usage";
}

type StudioroomFetchOptions = {
  method?: string;
  body?: unknown;
  path: string;
};

export async function studioroomFetch({
  path,
  method = "GET",
  body,
}: StudioroomFetchOptions) {
  const key = studioroomApiKey();
  if (!key) {
    throw new Error("STUDIOROOM_API_KEY is not set");
  }

  const url = path.startsWith("http")
    ? path
    : `${studioroomApiBase()}${path.startsWith("/") ? path : `/${path}`}`;

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "X-API-Key": key,
      Accept: "application/json",
      ...(body != null ? { "Content-Type": "application/json" } : {}),
    },
    body: body != null ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }

  return { ok: res.ok, status: res.status, json, text };
}

/**
 * Ask Studioroom to generate an image. Response shape varies by API version;
 * we normalize common fields: image_url / url / images[0].url / data.url
 */
export async function generateStudioroomImage(prompt: string) {
  const { ok, status, json, text } = await studioroomFetch({
    path: studioroomGeneratePath(),
    method: "POST",
    body: {
      prompt,
      // common aliases some APIs accept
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

function extractImageUrl(json: unknown): string | null {
  if (!json || typeof json !== "object") return null;
  const obj = json as Record<string, unknown>;

  for (const key of ["image_url", "url", "src", "download_url"]) {
    if (typeof obj[key] === "string" && obj[key]) return obj[key] as string;
  }

  const data = obj.data;
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    for (const key of ["image_url", "url", "src"]) {
      if (typeof d[key] === "string" && d[key]) return d[key] as string;
    }
  }

  const images = obj.images;
  if (Array.isArray(images) && images[0]) {
    const first = images[0];
    if (typeof first === "string") return first;
    if (first && typeof first === "object") {
      const f = first as Record<string, unknown>;
      for (const key of ["image_url", "url", "src"]) {
        if (typeof f[key] === "string" && f[key]) return f[key] as string;
      }
    }
  }

  const linkLines = obj.link_lines;
  if (Array.isArray(linkLines) && typeof linkLines[0] === "string") {
    const match = (linkLines[0] as string).match(/\((https?:\/\/[^)]+)\)/);
    if (match?.[1]) return match[1];
  }

  return null;
}

export async function downloadToBuffer(url: string) {
  const res = await fetch(url, { cache: "no-store" });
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
