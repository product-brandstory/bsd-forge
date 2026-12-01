import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { verifyMcpBearerToken } from "@/lib/mcp/auth";
import { MCP_SERVER_INSTRUCTIONS } from "@/lib/mcp/instructions";
import { getMcpPublicOrigin } from "@/lib/mcp/origin";
import { registerForgeMcpTools } from "@/lib/mcp/register-tools";
import { MCP_SCOPE_READ } from "@/lib/mcp/scopes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const baseHandler = createMcpHandler(
  (server) => {
    registerForgeMcpTools(server);
  },
  {
    serverInfo: {
      name: "forge",
      version: "1.0.0",
    },
    instructions: MCP_SERVER_INSTRUCTIONS,
  },
);

type RouteCtx = { params: Promise<Record<string, string>> };

function authHandlerFor(request: Request) {
  const origin = getMcpPublicOrigin(request);
  return withMcpAuth(baseHandler, verifyMcpBearerToken, {
    required: true,
    requiredScopes: [MCP_SCOPE_READ],
    resourceMetadataPath: "/.well-known/oauth-protected-resource",
    resourceUrl: origin,
  });
}

function wrap(
  makeHandler: (
    request: Request,
  ) => (request: Request, ctx?: RouteCtx) => Response | Promise<Response>,
) {
  return (request: Request, ctx: RouteCtx) =>
    makeHandler(request)(request, ctx);
}

export const GET = wrap(authHandlerFor);
export const POST = wrap(authHandlerFor);
export const DELETE = wrap(authHandlerFor);
