import {
  metadataCorsOptionsRequestHandler,
  protectedResourceHandler,
} from "mcp-handler";
import { getMcpPublicOrigin, oauthIssuer } from "@/lib/mcp/oauth/origin";
import { MCP_SCOPE_LEGACY, MCP_RISK_SCOPES } from "@/lib/mcp/scopes";

const corsHandler = metadataCorsOptionsRequestHandler();

/**
 * RFC 9728 discovery:
 * - /.well-known/oauth-protected-resource
 * - /.well-known/oauth-protected-resource/api/mcp  (path-appended; ChatGPT probes this)
 */
export async function GET(
  request: Request,
  _ctx: { params: Promise<{ slug?: string[] }> },
) {
  const origin = getMcpPublicOrigin(request);
  const handler = protectedResourceHandler({
    authServerUrls: [oauthIssuer(origin)],
    resourceUrl: `${origin}/api/mcp`,
  });
  const res = handler(request);
  try {
    const body = (await res.clone().json()) as Record<string, unknown>;
    return Response.json(
      {
        ...body,
        scopes_supported: [MCP_SCOPE_LEGACY, ...MCP_RISK_SCOPES],
        bearer_methods_supported: ["header"],
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=300",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "*",
        },
      },
    );
  } catch {
    return res;
  }
}

export { corsHandler as OPTIONS };
