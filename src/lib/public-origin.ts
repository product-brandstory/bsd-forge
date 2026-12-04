/**
 * Resolve the browser-facing site origin for redirects (billing, Stripe, etc.).
 * Never return Docker bind addresses like http://0.0.0.0:3000.
 */

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

function isUnusableHost(host: string): boolean {
  const h = host.toLowerCase().split(":")[0]!;
  return (
    h === "0.0.0.0" ||
    h === "[::]" ||
    h === "::" ||
    h === "*"
  );
}

function isLoopbackHost(host: string): boolean {
  const h = host.toLowerCase().split(":")[0]!;
  return h === "localhost" || h === "127.0.0.1" || h === "::1";
}

function envPublicOrigin(): string | null {
  const raw =
    process.env.FORGE_PUBLIC_ORIGIN?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.MCP_PUBLIC_URL?.trim() ||
    "";
  if (!raw) return null;
  try {
    const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
    if (isUnusableHost(url.hostname)) return null;
    return normalizeOrigin(url.origin);
  } catch {
    return null;
  }
}

function requestProto(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]!.trim() || "https";
  try {
    return new URL(request.url).protocol.replace(":", "") || "https";
  } catch {
    return "https";
  }
}

function originFromHostHeader(hostRaw: string, proto: string): string | null {
  const host = hostRaw.split(",")[0]!.trim();
  if (!host || isUnusableHost(host)) return null;
  return normalizeOrigin(`${proto}://${host}`);
}

/**
 * Public HTTPS/HTTP origin customers should see in the browser.
 * Prefer explicit env on hosted deploys; otherwise forwarded Host.
 */
export function getPublicOrigin(request?: Request): string {
  const fromEnv = envPublicOrigin();

  if (request) {
    const proto = requestProto(request);
    const forwardedHost = request.headers.get("x-forwarded-host");
    if (forwardedHost) {
      const fromForwarded = originFromHostHeader(forwardedHost, proto);
      if (fromForwarded && !isUnusableHost(new URL(fromForwarded).hostname)) {
        // Prefer real public host over env only when it isn't loopback,
        // so local ngrok / custom domains still win.
        if (!isLoopbackHost(new URL(fromForwarded).hostname)) {
          return fromForwarded;
        }
      }
    }

    const hostHeader = request.headers.get("host");
    if (hostHeader) {
      const fromHost = originFromHostHeader(hostHeader, proto);
      if (fromHost) {
        const hostname = new URL(fromHost).hostname;
        if (!isUnusableHost(hostname) && !isLoopbackHost(hostname)) {
          return fromHost;
        }
      }
    }
  }

  if (fromEnv) return fromEnv;

  if (request) {
    try {
      const url = new URL(request.url);
      if (!isUnusableHost(url.hostname)) {
        if (isLoopbackHost(url.hostname)) {
          const host =
            url.hostname === "0.0.0.0" ? "127.0.0.1" : url.hostname;
          return `${url.protocol}//${host}${url.port ? `:${url.port}` : ""}`;
        }
        return url.origin;
      }
    } catch {
      /* ignore */
    }
  }

  return "http://127.0.0.1:3000";
}

/** Turn an absolute URL into a same-site path when possible. */
export function toSameOriginPath(urlOrPath: string, origin: string): string {
  if (urlOrPath.startsWith("/")) return urlOrPath;
  try {
    const u = new URL(urlOrPath);
    const o = new URL(origin);
    if (u.origin === o.origin || isUnusableHost(u.hostname)) {
      return `${u.pathname}${u.search}${u.hash}`;
    }
  } catch {
    /* ignore */
  }
  return urlOrPath;
}
