import { NextResponse } from "next/server";
import { registerOAuthClient } from "@/lib/mcp/oauth/store";

export const dynamic = "force-dynamic";

/** RFC 7591 dynamic client registration (ChatGPT / Claude Connectors). */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      client_name?: string;
      redirect_uris?: string[];
      token_endpoint_auth_method?: string;
      grant_types?: string[];
      response_types?: string[];
      logo_uri?: string;
      client_uri?: string;
    };

    const client = await registerOAuthClient(body);
    const now = Math.floor(Date.now() / 1000);
    return NextResponse.json(
      {
        ...client,
        grant_types: body.grant_types ?? ["authorization_code"],
        response_types: body.response_types ?? ["code"],
        token_endpoint_auth_method: body.token_endpoint_auth_method ?? "none",
        client_id_issued_at: now,
      },
      {
        status: 201,
        headers: corsHeaders(),
      },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Registration failed.";
    console.error("[oauth/register]", message);
    return NextResponse.json(
      { error: "invalid_client_metadata", error_description: message },
      { status: 400, headers: corsHeaders() },
    );
  }
}

function corsHeaders(): HeadersInit {
  return {
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  };
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      ...corsHeaders(),
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
