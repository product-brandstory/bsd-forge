import { getPreviewInternal } from "@/lib/preview-runner";
import { loadAccessibleProject } from "@/lib/project-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; path?: string[] }> };

/**
 * Proxy the project's local preview server so remote team browsers
 * can load it (127.0.0.1 on the server is not reachable from their PCs).
 */
export async function GET(request: Request, context: Ctx) {
  const { id, path: parts } = await context.params;
  const access = await loadAccessibleProject(id);
  if (!access.ok) {
    return new Response(access.error, { status: access.status });
  }

  const internal = getPreviewInternal(id);
  if (internal.status !== "running" || !internal.url || !internal.port) {
    return new Response(
      "Preview server is not running. Click Dev server in the Preview panel.",
      { status: 503 },
    );
  }

  const suffix = (parts ?? []).join("/");
  const target = suffix
    ? `${internal.url.replace(/\/$/, "")}/${suffix}`
    : `${internal.url.replace(/\/$/, "")}/`;

  const incoming = new URL(request.url);
  const upstreamUrl = new URL(target);
  incoming.searchParams.forEach((value, key) => {
    upstreamUrl.searchParams.set(key, value);
  });

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      headers: {
        Accept: request.headers.get("Accept") || "*/*",
      },
      redirect: "manual",
      cache: "no-store",
    });
  } catch (err) {
    return new Response(
      err instanceof Error ? err.message : "Proxy failed",
      { status: 502 },
    );
  }

  const baseHref = `/api/projects/${id}/preview/proxy/`;
  const contentType = upstream.headers.get("content-type") || "";

  if (contentType.includes("text/html")) {
    let html = await upstream.text();
    if (!/<base\s/i.test(html)) {
      html = html.replace(
        /<head([^>]*)>/i,
        `<head$1><base href="${baseHref}">`,
      );
    }
    return new Response(html, {
      status: upstream.status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  const headers = new Headers();
  const pass = ["content-type", "cache-control", "content-length"];
  for (const key of pass) {
    const value = upstream.headers.get(key);
    if (value) headers.set(key, value);
  }
  headers.set("Cache-Control", "no-store");

  return new Response(upstream.body, {
    status: upstream.status,
    headers,
  });
}
