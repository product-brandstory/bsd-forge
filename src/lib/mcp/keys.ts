import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import { getOrgById, getUserById } from "@/lib/accounts";
import { dataRoot } from "@/lib/paths";
import {
  MCP_SCOPE_LEGACY,
  normalizeRequestedScopes,
  type McpRiskScope,
} from "@/lib/mcp/scopes";

export type McpApiKeyPublic = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  orgId: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
};

export type VerifiedMcpKey = {
  keyId: string;
  userId: string;
  orgId: string;
  scopes: string[];
};

type McpKeyRecord = {
  id: string;
  userId: string;
  orgId: string;
  name: string;
  keyPrefix: string;
  keyHash: string;
  scopes: string[];
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
};

type KeysStore = { keys: McpKeyRecord[] };

const KEY_PREFIX = "forge_live_";

function keysPath() {
  return path.join(dataRoot(), "mcp-keys.json");
}

function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey, "utf8").digest("hex");
}

function generateRawKey(): string {
  return `${KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
}

function toPublic(row: McpKeyRecord): McpApiKeyPublic {
  return {
    id: row.id,
    name: row.name,
    keyPrefix: row.keyPrefix,
    scopes: row.scopes?.length ? row.scopes : [MCP_SCOPE_LEGACY],
    orgId: row.orgId,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    lastUsedAt: row.lastUsedAt,
    createdAt: row.createdAt,
  };
}

async function readStore(): Promise<KeysStore> {
  try {
    const raw = await fs.readFile(keysPath(), "utf8");
    const parsed = JSON.parse(raw) as KeysStore;
    return { keys: Array.isArray(parsed.keys) ? parsed.keys : [] };
  } catch {
    return { keys: [] };
  }
}

async function writeStore(store: KeysStore) {
  const file = keysPath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tmp, file);
}

/** Create key. Raw secret returned once; only hash stored. */
export async function createMcpApiKey(
  userId: string,
  opts: {
    name?: string;
    orgId: string;
    scopes?: McpRiskScope[] | string[];
    /** Days until expiry. Default 90. Pass 0 for no expiry. */
    expiresInDays?: number | null;
  },
): Promise<{ key: McpApiKeyPublic; secret: string }> {
  const store = await readStore();
  const maxKeys = Number(process.env.MCP_MAX_KEYS_PER_USER) || 10;
  const activeCount = store.keys.filter(
    (k) => k.userId === userId && !k.revokedAt,
  ).length;
  if (activeCount >= maxKeys) {
    throw new Error(
      `Key limit reached (${maxKeys} active). Revoke an unused key first.`,
    );
  }

  const secret = generateRawKey();
  const keyHash = hashApiKey(secret);
  const keyPrefix = secret.slice(0, 12);

  const expiresInDays =
    opts.expiresInDays === 0
      ? null
      : typeof opts.expiresInDays === "number" &&
          Number.isFinite(opts.expiresInDays) &&
          opts.expiresInDays > 0
        ? Math.floor(opts.expiresInDays)
        : 90;

  const expiresAt =
    expiresInDays == null
      ? null
      : new Date(Date.now() + expiresInDays * 86_400_000).toISOString();

  const scopes = opts.scopes?.length
    ? normalizeRequestedScopes(opts.scopes).split(/\s+/).filter(Boolean)
    : [MCP_SCOPE_LEGACY];

  const row: McpKeyRecord = {
    id: nanoid(12),
    userId,
    orgId: opts.orgId,
    name: opts.name?.trim() || "Default",
    keyPrefix,
    keyHash,
    scopes,
    expiresAt,
    revokedAt: null,
    lastUsedAt: null,
    createdAt: new Date().toISOString(),
  };

  store.keys.unshift(row);
  await writeStore(store);
  return { key: toPublic(row), secret };
}

export async function listMcpApiKeys(userId: string): Promise<McpApiKeyPublic[]> {
  const store = await readStore();
  return store.keys
    .filter((k) => k.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(toPublic);
}

export async function revokeMcpApiKey(
  userId: string,
  keyId: string,
): Promise<void> {
  const store = await readStore();
  const row = store.keys.find((k) => k.id === keyId && k.userId === userId);
  if (!row || row.revokedAt) {
    throw new Error("Key not found or already revoked.");
  }
  row.revokedAt = new Date().toISOString();
  await writeStore(store);
}

/** Verify bearer secret via hash lookup. */
export async function verifyMcpApiKey(
  rawToken: string,
): Promise<VerifiedMcpKey | null> {
  const token = rawToken.trim();
  if (!token.startsWith(KEY_PREFIX) || token.length < 20) return null;

  const keyHash = hashApiKey(token);
  const store = await readStore();
  const row = store.keys.find((k) => k.keyHash === keyHash && !k.revokedAt);
  if (!row) return null;

  if (row.expiresAt && Date.parse(row.expiresAt) < Date.now()) return null;

  const user = await getUserById(row.userId);
  if (!user) return null;

  const org = await getOrgById(row.orgId || user.orgId);
  if (!org || org.status === "suspended") return null;

  row.lastUsedAt = new Date().toISOString();
  void writeStore(store).catch(() => undefined);

  return {
    keyId: row.id,
    userId: row.userId,
    orgId: row.orgId || user.orgId,
    scopes: row.scopes?.length ? row.scopes : [MCP_SCOPE_LEGACY],
  };
}
