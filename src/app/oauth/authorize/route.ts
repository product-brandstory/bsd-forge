import { NextResponse } from "next/server";
import { mcpAbsoluteUrl } from "@/lib/mcp/oauth/origin";
import { getOAuthClient, redirectUriAllowed } from "@/lib/mcp/oauth/store";
import { requireMcpSessionUser } from "@/lib/mcp/session";

export const dynamic = "force-dynamic";

/** OAuth 2.1 authorization endpoint (PKCE). Redirects to consent when signed in. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const responseType = url.searchParams.get("response_type");
  const clientId = url.searchParams.get("client_id");
  const redirectUri = url.searchParams.get("redirect_uri");
  const state = url.searchParams.get("state");
  const codeChallenge = url.searchParams.get("code_challenge");
  const codeChallengeMethod =
    url.searchParams.get("code_challenge_method") ?? "S256";
  const scope =
    url.searchParams.get("scope") ?? "mcp:read mcp:write mcp:spend";
  const resource = url.searchParams.get("resource");

  if (responseType !== "code") {
    return oauthError(redirectUri, "unsupported_response_type", state);
  }

  if (!clientId || !redirectUri || !codeChallenge) {
    return NextResponse.json(
      {
        error: "invalid_request",
        error_description: "Missing required parameters.",
      },
      { status: 400 },
    );
  }

  const client = await getOAuthClient(clientId);
  if (!client || !redirectUriAllowed(client, redirectUri)) {
    return NextResponse.json(
      {
        error: "invalid_client",
        error_description: "Unknown client or redirect URI.",
      },
      { status: 400 },
    );
  }

  const user = await requireMcpSessionUser();
  const returnPath = `${url.pathname}?${url.searchParams.toString()}`;

  if (!user) {
    const loginUrl = mcpAbsoluteUrl("/login", request);
    loginUrl.searchParams.set("next", returnPath);
    return NextResponse.redirect(loginUrl);
  }

  const consentUrl = mcpAbsoluteUrl("/mcp/oauth/consent", request);
  consentUrl.searchParams.set("client_id", clientId);
  consentUrl.searchParams.set("redirect_uri", redirectUri);
  consentUrl.searchParams.set("code_challenge", codeChallenge);
  consentUrl.searchParams.set("code_challenge_method", codeChallengeMethod);
  consentUrl.searchParams.set("scope", scope);
  if (state) consentUrl.searchParams.set("state", state);
  if (resource) consentUrl.searchParams.set("resource", resource);
  if (client.clientName) {
    consentUrl.searchParams.set("client_name", client.clientName);
  }
  if (client.logoUri) {
    consentUrl.searchParams.set("logo_uri", client.logoUri);
  }

  return NextResponse.redirect(consentUrl);
}

function oauthError(
  redirectUri: string | null,
  error: string,
  state: string | null,
): NextResponse {
  if (redirectUri) {
    try {
      const target = new URL(redirectUri);
      target.searchParams.set("error", error);
      if (state) target.searchParams.set("state", state);
      return NextResponse.redirect(target);
    } catch {
      /* fall through */
    }
  }
  return NextResponse.json({ error }, { status: 400 });
}
