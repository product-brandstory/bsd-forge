/** Prefer live request host (ngrok / prod) so OAuth `resource` matches what ChatGPT dialed. */

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

function isLocalHost(host: string): boolean {
  const h = host.toLowerCase().split(":")[0]!;
  return h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h === "::1";
}

function originFromHost(host: string, proto = "https"): string | null {
  const h = host.split(",")[0]!.trim();
  if (!h || isLocalHost(h)) return null;
  return `${proto}://${h}`;
}

function requestProto(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  try {
    return new URL(request.url).protocol.replace(":", "") || "https";
  } catch {
    return "https";
  }
}

function originFromRequest(request: Request): string | null {
  const proto = requestProto(request);

  const forwardedHost = request.headers.get("x-forwarded-host");
  if (forwardedHost) {
    const fromForwarded = originFromHost(forwardedHost, proto);
    if (fromForwarded) return fromForwarded;
  }

  const hostHeader = request.headers.get("host");
  if (hostHeader) {
    const fromHost = originFromHost(hostHeader, proto);
    if (fromHost) return fromHost;
  }

  try {
    const url = new URL(request.url);
    return originFromHost(url.host, url.protocol.replace(":", "") || proto);
  } catch {
    return null;
  }
}

function localOriginFromRequest(request: Request): string | null {
  const proto = requestProto(request) === "https" ? "https" : "http";
  const raw =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.split(",")[0]?.trim() ||
    "";
  if (raw && isLocalHost(raw)) {
    const host = raw.replace(/^0\.0\.0\.0/i, "127.0.0.1");
    return `${proto}://${host}`;
  }
  try {
    const url = new URL(request.url);
    if (isLocalHost(url.hostname)) {
      const host = url.hostname === "0.0.0.0" ? "127.0.0.1" : url.hostname;
      return `${url.protocol}//${host}${url.port ? `:${url.port}` : ""}`;
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Public site origin for OAuth issuer + MCP deep links. */
export function getMcpPublicOrigin(request?: Request): string {
  if (request) {
    const fromRequest = originFromRequest(request);
    if (fromRequest) return fromRequest;
    const local = localOriginFromRequest(request);
    if (local) return local;
  }

  const explicit =
    process.env.MCP_PUBLIC_URL?.trim() ||
    process.env.FORGE_PUBLIC_ORIGIN?.trim();
  if (explicit) return normalizeOrigin(explicit);

  if (request) {
    try {
      return new URL(request.url).origin;
    } catch {
      /* fall through */
    }
  }

  return "http://127.0.0.1:3000";
}

export function mcpAbsoluteUrl(path: string, request?: Request): URL {
  const origin = getMcpPublicOrigin(request);
  const p = path.startsWith("/") ? path : `/${path}`;
  return new URL(p, `${origin}/`);
}

export function mcpResourceUrl(origin: string): string {
  return `${origin.replace(/\/+$/, "")}/api/mcp`;
}

export function oauthIssuer(origin: string): string {
  return origin.replace(/\/+$/, "");
}
