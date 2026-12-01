import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import { getOrgById, getUserById } from "@/lib/accounts";
import { dataRoot } from "@/lib/paths";
import { verifyPkce } from "@/lib/mcp/oauth/pkce";
import {
  MCP_RISK_SCOPES,
  MCP_SCOPE_LEGACY,
  normalizeRequestedScopes,
} from "@/lib/mcp/scopes";

const ACCESS_TOKEN_PREFIX = "forge_at_";
const CODE_TTL_MS = 10 * 60 * 1000;
const ACCESS_TTL_MS = 60 * 60 * 1000;

/** Defaults when DCR omits redirect_uris (Claude / ChatGPT common callbacks). */
const DEFAULT_OAUTH_REDIRECT_URIS = [
  "https://chatgpt.com/connector_platform_oauth_redirect",
  "https://claude.ai/api/mcp/auth_callback",
  "http://localhost/callback",
  "http://127.0.0.1/callback",
];

export type OAuthClient = {
  clientId: string;
  clientName: string | null;
  redirectUris: string[];
  logoUri: string | null;
  clientUri: string | null;
};

type StoredClient = {
  clientId: string;
  clientName: string | null;
  redirectUris: string[];
  tokenEndpointAuthMethod: string;
  logoUri: string | null;
  clientUri: string | null;
  createdAt: string;
};

type AuthCode = {
  id: string;
  codeHash: string;
  clientId: string;
  userId: string;
  orgId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scope: string;
  resource: string | null;
  expiresAt: string;
  usedAt: string | null;
};

type AccessToken = {
  id: string;
  tokenHash: string;
  clientId: string;
  userId: string;
  orgId: string;
  scope: string;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
};

type OAuthStore = {
  clients: StoredClient[];
  codes: AuthCode[];
  tokens: AccessToken[];
};

function storePath() {
  return path.join(dataRoot(), "mcp-oauth.json");
}

function hashSecret(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

function randomClientId(): string {
  return `mcp_${randomBytes(16).toString("base64url")}`;
}

function randomAccessToken(): string {
  return `${ACCESS_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

function randomAuthCode(): string {
  return randomBytes(32).toString("base64url");
}

function sanitizeHttpsUri(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function readStore(): Promise<OAuthStore> {
  try {
    const raw = await fs.readFile(storePath(), "utf8");
    const parsed = JSON.parse(raw) as OAuthStore;
    return {
      clients: Array.isArray(parsed.clients) ? parsed.clients : [],
      codes: Array.isArray(parsed.codes) ? parsed.codes : [],
      tokens: Array.isArray(parsed.tokens) ? parsed.tokens : [],
    };
  } catch {
    return { clients: [], codes: [], tokens: [] };
  }
}

async function writeStore(store: OAuthStore) {
  const file = storePath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  // Prune expired used codes / old tokens to keep file small
  const now = Date.now();
  store.codes = store.codes.filter((c) => {
    if (c.usedAt) return Date.parse(c.usedAt) > now - 24 * 60 * 60 * 1000;
    return Date.parse(c.expiresAt) > now - 60 * 60 * 1000;
  });
  store.tokens = store.tokens.filter(
    (t) => !t.revokedAt && Date.parse(t.expiresAt) > now - 7 * 24 * 60 * 60 * 1000,
  );
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tmp, file);
}

function toPublicClient(row: StoredClient): OAuthClient {
  return {
    clientId: row.clientId,
    clientName: row.clientName,
    redirectUris: row.redirectUris ?? [],
    logoUri: row.logoUri,
    clientUri: row.clientUri,
  };
}

/** ChatGPT CIMD: client_id is an HTTPS metadata document URL. */
async function resolveCimdClient(clientId: string): Promise<OAuthClient | null> {
  let url: URL;
  try {
    url = new URL(clientId);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (
    !url.hostname.endsWith("chatgpt.com") &&
    !url.hostname.endsWith("openai.com")
  ) {
    return null;
  }

  try {
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      client_id?: string;
      client_name?: string;
      redirect_uris?: string[];
      logo_uri?: string;
      client_uri?: string;
    };
    const redirectUris = (body.redirect_uris ?? [])
      .map((u) => u.trim())
      .filter(Boolean);
    if (!redirectUris.length) {
      redirectUris.push(...DEFAULT_OAUTH_REDIRECT_URIS);
    }
    return {
      clientId,
      clientName: body.client_name?.trim() || "ChatGPT",
      redirectUris,
      logoUri: sanitizeHttpsUri(body.logo_uri),
      clientUri: sanitizeHttpsUri(body.client_uri),
    };
  } catch {
    // Fallback for known ChatGPT hosts when metadata fetch fails
    return {
      clientId,
      clientName: "ChatGPT",
      redirectUris: [
        "https://chatgpt.com/connector_platform_oauth_redirect",
        ...DEFAULT_OAUTH_REDIRECT_URIS,
      ],
      logoUri: null,
      clientUri: "https://chatgpt.com",
    };
  }
}

export async function registerOAuthClient(body: {
  client_name?: string;
  redirect_uris?: string[];
  token_endpoint_auth_method?: string;
  logo_uri?: string;
  client_uri?: string;
}): Promise<{
  client_id: string;
  client_name: string;
  redirect_uris: string[];
  logo_uri?: string;
  client_uri?: string;
}> {
  const redirectUris = (body.redirect_uris ?? [])
    .map((u) => u.trim())
    .filter(Boolean);
  const finalRedirectUris = redirectUris.length
    ? redirectUris
    : DEFAULT_OAUTH_REDIRECT_URIS;

  const clientId = randomClientId();
  const clientName = body.client_name?.trim() || "MCP Client";
  const logoUri = sanitizeHttpsUri(body.logo_uri);
  const clientUri = sanitizeHttpsUri(body.client_uri);

  const store = await readStore();
  store.clients.unshift({
    clientId,
    clientName,
    redirectUris: finalRedirectUris,
    tokenEndpointAuthMethod: body.token_endpoint_auth_method ?? "none",
    logoUri,
    clientUri,
    createdAt: new Date().toISOString(),
  });
  await writeStore(store);

  return {
    client_id: clientId,
    client_name: clientName,
    redirect_uris: finalRedirectUris,
    ...(logoUri ? { logo_uri: logoUri } : {}),
    ...(clientUri ? { client_uri: clientUri } : {}),
  };
}

export async function getOAuthClient(
  clientId: string,
): Promise<OAuthClient | null> {
  const id = clientId.trim();
  if (!id) return null;

  const store = await readStore();
  const row = store.clients.find((c) => c.clientId === id);
  if (row) return toPublicClient(row);

  if (id.startsWith("https://")) {
    return resolveCimdClient(id);
  }
  return null;
}

export function redirectUriAllowed(
  client: OAuthClient,
  redirectUri: string,
): boolean {
  const uri = redirectUri.trim();
  if (client.redirectUris.some((allowed) => allowed === uri)) return true;

  // ChatGPT callback-id specific redirects: https://chatgpt.com/connector/oauth/{id}
  try {
    const u = new URL(uri);
    if (
      u.hostname === "chatgpt.com" &&
      u.pathname.startsWith("/connector/oauth/")
    ) {
      return (
        client.clientId.includes("chatgpt.com") ||
        client.redirectUris.some((r) => r.includes("chatgpt.com"))
      );
    }
  } catch {
    /* ignore */
  }
  return false;
}

export async function createAuthorizationCode(options: {
  clientId: string;
  userId: string;
  orgId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scope?: string;
  resource?: string | null;
}): Promise<string> {
  const code = randomAuthCode();
  const scope = normalizeRequestedScopes(options.scope);
  const store = await readStore();

  // Persist CIMD clients so token exchange can resolve them offline
  if (
    options.clientId.startsWith("https://") &&
    !store.clients.some((c) => c.clientId === options.clientId)
  ) {
    const cimd = await resolveCimdClient(options.clientId);
    if (cimd) {
      store.clients.unshift({
        clientId: cimd.clientId,
        clientName: cimd.clientName,
        redirectUris: cimd.redirectUris,
        tokenEndpointAuthMethod: "none",
        logoUri: cimd.logoUri,
        clientUri: cimd.clientUri,
        createdAt: new Date().toISOString(),
      });
    }
  }

  store.codes.unshift({
    id: nanoid(12),
    codeHash: hashSecret(code),
    clientId: options.clientId,
    userId: options.userId,
    orgId: options.orgId,
    redirectUri: options.redirectUri,
    codeChallenge: options.codeChallenge,
    codeChallengeMethod: options.codeChallengeMethod || "S256",
    scope,
    resource: options.resource ?? null,
    expiresAt: new Date(Date.now() + CODE_TTL_MS).toISOString(),
    usedAt: null,
  });
  await writeStore(store);
  return code;
}

export async function exchangeAuthorizationCode(options: {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<{
  access_token: string;
  expires_in: number;
  token_type: string;
  scope: string;
  org_id: string;
}> {
  const store = await readStore();
  const codeHash = hashSecret(options.code.trim());
  const row = store.codes.find((c) => c.codeHash === codeHash && !c.usedAt);

  if (!row) throw new Error("invalid_grant");
  if (Date.parse(row.expiresAt) < Date.now()) throw new Error("invalid_grant");
  if (row.clientId !== options.clientId.trim()) throw new Error("invalid_grant");
  if (row.redirectUri !== options.redirectUri.trim()) {
    throw new Error("invalid_grant");
  }

  const ok = verifyPkce({
    codeVerifier: options.codeVerifier,
    codeChallenge: row.codeChallenge,
    method: row.codeChallengeMethod,
  });
  if (!ok) throw new Error("invalid_grant");

  row.usedAt = new Date().toISOString();

  const accessToken = randomAccessToken();
  const expiresIn = Math.floor(ACCESS_TTL_MS / 1000);
  store.tokens.unshift({
    id: nanoid(12),
    tokenHash: hashSecret(accessToken),
    clientId: row.clientId,
    userId: row.userId,
    orgId: row.orgId,
    scope: row.scope,
    expiresAt: new Date(Date.now() + ACCESS_TTL_MS).toISOString(),
    revokedAt: null,
    lastUsedAt: null,
    createdAt: new Date().toISOString(),
  });
  await writeStore(store);

  return {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: expiresIn,
    scope: row.scope,
    org_id: row.orgId,
  };
}

export async function verifyOAuthAccessToken(rawToken: string): Promise<{
  userId: string;
  tokenId: string;
  clientId: string;
  scope: string;
  orgId: string;
} | null> {
  const token = rawToken.trim();
  if (!token.startsWith(ACCESS_TOKEN_PREFIX)) return null;

  const store = await readStore();
  const data = store.tokens.find(
    (t) => t.tokenHash === hashSecret(token) && !t.revokedAt,
  );
  if (!data) return null;
  if (Date.parse(data.expiresAt) < Date.now()) return null;

  const user = await getUserById(data.userId);
  if (!user) return null;
  const org = await getOrgById(data.orgId || user.orgId);
  if (!org || org.status === "suspended") return null;

  data.lastUsedAt = new Date().toISOString();
  void writeStore(store).catch(() => undefined);

  return {
    userId: data.userId,
    tokenId: data.id,
    clientId: data.clientId,
    scope: data.scope || MCP_SCOPE_LEGACY,
    orgId: data.orgId || user.orgId,
  };
}

export function buildAuthorizationServerMetadata(origin: string) {
  const base = origin.replace(/\/+$/, "");
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/oauth/token`,
    registration_endpoint: `${base}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256", "plain"],
    token_endpoint_auth_methods_supported: ["none"],
    // ChatGPT prefers CIMD when advertised; DCR remains available.
    client_id_metadata_document_supported: true,
    scopes_supported: [MCP_SCOPE_LEGACY, ...MCP_RISK_SCOPES],
  };
}
