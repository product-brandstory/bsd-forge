import { createHash } from "node:crypto";

function base64Url(buf: Buffer): string {
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function verifyPkce(options: {
  codeVerifier: string;
  codeChallenge: string;
  method: string;
}): boolean {
  const verifier = options.codeVerifier.trim();
  const challenge = options.codeChallenge.trim();
  const method = options.method.trim() || "S256";

  if (!verifier || !challenge) return false;

  if (method === "plain") {
    return verifier === challenge;
  }

  if (method === "S256") {
    const hash = createHash("sha256").update(verifier, "utf8").digest();
    return base64Url(hash) === challenge;
  }

  return false;
}
