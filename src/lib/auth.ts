import {
  accessCredentialsConfigured,
  accessPassword,
  accessUsername,
  sessionSecret,
} from "@/lib/hosted";

export const SESSION_COOKIE = "forge_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 14; // 14 days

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
  // Fast non-crypto stamp for session invalidation (HMAC still protects the cookie)
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export async function createSessionToken() {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_SEC;
  const payload = b64url(
    JSON.stringify({
      exp,
      v: 2,
      cv: credentialsVersion(),
      u: accessUsername(),
    }),
  );
  const sig = await sign(payload);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
): Promise<boolean> {
  if (!token) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  try {
    const expected = await sign(payload);
    const a = fromB64url(sig);
    const b = fromB64url(expected);
    if (!timingSafeEqualBytes(a, b)) return false;
    const json = new TextDecoder().decode(fromB64url(payload));
    const data = JSON.parse(json) as {
      exp?: number;
      cv?: string;
      v?: number;
    };
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return false;
    // Env credentials changed → force re-login
    if (data.cv !== credentialsVersion()) return false;
    return true;
  } catch {
    return false;
  }
}

export function authRequired() {
  return accessCredentialsConfigured();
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
