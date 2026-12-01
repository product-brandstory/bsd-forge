import { NextResponse } from "next/server";
import { getMcpPublicOrigin } from "@/lib/mcp/oauth/origin";
import { buildAuthorizationServerMetadata } from "@/lib/mcp/oauth/store";

export const dynamic = "force-dynamic";

/**
 * RFC 8414 discovery (+ path-appended variants ChatGPT may probe):
 * - /.well-known/oauth-authorization-server
 * - /.well-known/oauth-authorization-server/api/mcp
 */
export async function GET(request: Request) {
  const origin = getMcpPublicOrigin(request);
  const metadata = buildAuthorizationServerMetadata(origin);
  return NextResponse.json(metadata, {
    headers: {
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "*",
    },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "*",
    },
  });
}
