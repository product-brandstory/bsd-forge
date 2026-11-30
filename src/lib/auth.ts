import {
  accessCredentialsConfigured,
  accessPassword,
  accessUsername,
  sessionSecret,
} from "@/lib/hosted";
import type { UserRole } from "@/lib/accounts";

export const SESSION_COOKIE = "forge_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 14; // 14 days

export type SessionPayload = {
  exp: number;
  v: number;
  userId: string;
  orgId: string;
  role: UserRole;
  email?: string;
  /** Legacy team-password fingerprint (v2 sessions). */
  cv?: string;
  u?: string;
};

function b64url(bytes: ArrayBuffer | Uint8Array | string) {
  let buf: Uint8Array;
  if (typeof bytes === "string") {
    buf = new TextEncoder().encode(bytes);
  } else if (bytes instanceof Uint8Array) {
    buf = bytes;
  } else {
    buf = new Uint8Array(bytes);
  }
  let str = "";
  for (let i = 0; i < buf.length; i++) str += String.fromCharCode(buf[i]!);
  const b64 =
    typeof btoa === "function"
      ? btoa(str)
      : Buffer.from(buf).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromB64url(input: string): Uint8Array {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
  if (typeof atob === "function") {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

async function hmacKey() {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(sessionSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

async function sign(payload: string) {
  const key = await hmacKey();
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload),
  );
  return b64url(sig);
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

function timingSafeEqualString(a: string, b: string) {
  const ae = new TextEncoder().encode(a);
  const be = new TextEncoder().encode(b);
  return timingSafeEqualBytes(ae, be);
}

/** Fingerprint of current env credentials — changes when username/password change. */
export function credentialsVersion() {
  const raw = `${accessUsername()}\n${accessPassword()}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export async function createSessionToken(input: {
  userId: string;
  orgId: string;
  role: UserRole;
  email?: string;
}) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_SEC;
  const payload = b64url(
    JSON.stringify({
      exp,
      v: 3,
      userId: input.userId,
      orgId: input.orgId,
      role: input.role,
      email: input.email,
    } satisfies SessionPayload),
  );
  const sig = await sign(payload);
  return `${payload}.${sig}`;
}

/** @deprecated legacy shared-password token — prefer createSessionToken with user */
export async function createLegacySessionToken() {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_SEC;
  const payload = b64url(
    JSON.stringify({
      exp,
      v: 2,
      cv: credentialsVersion(),
      u: accessUsername(),
      userId: "legacy",
      orgId: "legacy",
      role: "super_admin" as UserRole,
    }),
  );
  const sig = await sign(payload);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
): Promise<boolean> {
  const session = await readSessionToken(token);
  return Boolean(session);
}

export async function readSessionToken(
  token: string | undefined | null,
): Promise<SessionPayload | null> {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  try {
    const expected = await sign(payload);
    const a = fromB64url(sig);
    const b = fromB64url(expected);
    if (!timingSafeEqualBytes(a, b)) return null;
    const json = new TextDecoder().decode(fromB64url(payload));
    const data = JSON.parse(json) as SessionPayload;
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    if (data.v === 2) {
      if (data.cv !== credentialsVersion()) return null;
      return {
        exp: data.exp,
        v: 2,
        userId: data.userId || "legacy",
        orgId: data.orgId || "legacy",
        role: "super_admin",
        u: data.u,
        cv: data.cv,
      };
    }
    if (data.v !== 3 || !data.userId || !data.orgId || !data.role) return null;
    return data;
  } catch {
    return null;
  }
}

export function authRequired() {
  // SaaS accounts always require login when password gate or FORGE_SAAS is on.
  if (process.env.FORGE_SAAS === "0" || process.env.FORGE_SAAS === "false") {
    return accessCredentialsConfigured();
  }
  return true;
}

export function checkCredentials(username: string, password: string) {
  if (!accessCredentialsConfigured()) return true;
  const userOk = timingSafeEqualString(username.trim(), accessUsername());
  const passOk = timingSafeEqualString(password, accessPassword());
  return userOk && passOk;
}

/** @deprecated use checkCredentials */
export function checkPassword(password: string) {
  return checkCredentials(accessUsername(), password);
}

export function sessionCookieMaxAge() {
  return MAX_AGE_SEC;
}
