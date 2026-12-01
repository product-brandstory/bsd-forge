import type { AuthInfo } from "@modelcontextprotocol/server";
import { expandMcpScopes, MCP_SCOPE_LEGACY } from "@/lib/mcp/scopes";
import { verifyMcpApiKey, type VerifiedMcpKey } from "@/lib/mcp/keys";
import { verifyOAuthAccessToken } from "@/lib/mcp/oauth/store";

export type McpAuthExtra = {
  userId: string;
  keyId: string;
  orgId: string;
  authMethod?: "api_key" | "oauth";
};

export function getVerifiedFromAuth(
  authInfo: AuthInfo | undefined,
): VerifiedMcpKey | null {
  if (!authInfo?.extra) return null;
  const extra = authInfo.extra as Partial<McpAuthExtra>;
  if (!extra.userId || !extra.keyId || !extra.orgId) return null;
  return {
    userId: extra.userId,
    keyId: extra.keyId,
    orgId: extra.orgId,
    scopes: authInfo.scopes ?? [MCP_SCOPE_LEGACY],
  };
}

/** Bearer API key or OAuth access token (ChatGPT / Claude connectors). */
export async function verifyMcpBearerToken(
  _req: Request,
  bearerToken?: string,
): Promise<AuthInfo | undefined> {
  if (!bearerToken) return undefined;

  const token = bearerToken.trim();

  const apiKey = await verifyMcpApiKey(token);
  if (apiKey) {
    const scopes = expandMcpScopes(apiKey.scopes);
    return {
      token,
      scopes,
      clientId: apiKey.keyId,
      extra: {
        userId: apiKey.userId,
        keyId: apiKey.keyId,
        orgId: apiKey.orgId,
        authMethod: "api_key",
      } satisfies McpAuthExtra,
    };
  }

  const oauth = await verifyOAuthAccessToken(token);
  if (oauth) {
    const scopes = expandMcpScopes(oauth.scope);
    return {
      token,
      scopes,
      clientId: oauth.clientId,
      extra: {
        userId: oauth.userId,
        keyId: `oauth:${oauth.tokenId}`,
        orgId: oauth.orgId,
        authMethod: "oauth",
      } satisfies McpAuthExtra,
    };
  }

  return undefined;
}
