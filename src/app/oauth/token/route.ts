import { NextResponse } from "next/server";
import { exchangeAuthorizationCode } from "@/lib/mcp/oauth/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: URLSearchParams;
  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("application/json")) {
      const json = (await request.json()) as Record<string, string>;
      body = new URLSearchParams(json);
    } else {
      body = new URLSearchParams(await request.text());
    }
  } catch {
    return tokenError("invalid_request", "Could not parse body.");
  }

  const grantType = body.get("grant_type");
  if (grantType !== "authorization_code") {
    return tokenError(
      "unsupported_grant_type",
      "Only authorization_code is supported.",
    );
  }

  const code = body.get("code");
  const clientId = body.get("client_id");
  const redirectUri = body.get("redirect_uri");
  const codeVerifier = body.get("code_verifier");

  if (!code || !clientId || !redirectUri || !codeVerifier) {
    return tokenError(
      "invalid_request",
      "Missing code, client_id, redirect_uri, or code_verifier.",
    );
  }

  try {
    const token = await exchangeAuthorizationCode({
      code,
      clientId,
      redirectUri,
      codeVerifier,
    });
    return NextResponse.json(token, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "invalid_grant";
    return tokenError("invalid_grant", message);
  }
}

function tokenError(error: string, description: string) {
  return NextResponse.json(
    { error, error_description: description },
    { status: 400, headers: { "Cache-Control": "no-store" } },
  );
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}
