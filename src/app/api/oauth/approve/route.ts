import { NextResponse } from "next/server";
import {
  createAuthorizationCode,
  getOAuthClient,
  redirectUriAllowed,
} from "@/lib/mcp/oauth/store";
import { MCP_RISK_SCOPES, normalizeRequestedScopes } from "@/lib/mcp/scopes";
import { requireMcpSessionUser } from "@/lib/mcp/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireMcpSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const form = await request.formData();
    const clientId = String(form.get("client_id") ?? "").trim();
    const redirectUri = String(form.get("redirect_uri") ?? "").trim();
    const codeChallenge = String(form.get("code_challenge") ?? "").trim();
    const codeChallengeMethod =
      String(form.get("code_challenge_method") ?? "S256").trim() || "S256";
    const state = String(form.get("state") ?? "").trim();
    const resource = String(form.get("resource") ?? "").trim() || null;
    const orgId =
      String(form.get("organization_id") ?? "").trim() || user.orgId;

    const scopeFields = form
      .getAll("scope")
      .map((v) => String(v).trim())
      .filter(Boolean);
    const scopeRaw =
      scopeFields.length > 0
        ? scopeFields.join(" ")
        : String(form.get("scope") ?? "").trim() || MCP_RISK_SCOPES.join(" ");

    if (!clientId || !redirectUri || !codeChallenge) {
      return NextResponse.json(
        { error: "Missing required fields." },
        { status: 400 },
      );
    }

    if (orgId !== user.orgId) {
      return NextResponse.json(
        { error: "You can only connect your own workspace." },
        { status: 403 },
      );
    }

    const client = await getOAuthClient(clientId);
    if (!client || !redirectUriAllowed(client, redirectUri)) {
      return NextResponse.json({ error: "Invalid client." }, { status: 400 });
    }

    const scope = normalizeRequestedScopes(scopeRaw);
    const code = await createAuthorizationCode({
      clientId,
      userId: user.id,
      orgId,
      redirectUri,
      codeChallenge,
      codeChallengeMethod,
      scope,
      resource,
    });

    const target = new URL(redirectUri);
    target.searchParams.set("code", code);
    if (state) target.searchParams.set("state", state);

    if (request.headers.get("accept")?.includes("application/json")) {
      return NextResponse.json({
        redirect_url: target.toString(),
        organization_id: orgId,
        scope,
      });
    }

    return NextResponse.redirect(target, 303);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Authorization failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
