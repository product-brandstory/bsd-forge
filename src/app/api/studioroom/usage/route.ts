import { NextResponse } from "next/server";
import {
  studioroomConfigured,
  studioroomFetch,
  studioroomUsagePath,
} from "@/lib/studioroom";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!studioroomConfigured()) {
    return NextResponse.json(
      { error: "STUDIOROOM_API_KEY not set" },
      { status: 400 },
    );
  }

  try {
    const path = studioroomUsagePath();
    if (/mcp/i.test(path)) {
      const { ok, status, json, text } = await studioroomFetch({
        path,
        method: "POST",
        body: {
          jsonrpc: "2.0",
          id: Date.now(),
          method: "tools/call",
          params: { name: "get_usage", arguments: { days: 14 } },
        },
      });
      if (!ok) {
        return NextResponse.json(
          {
            error: "Studioroom usage request failed",
            status,
            detail: json ?? text.slice(0, 240),
            hint: "Ensure STUDIOROOM_API_KEY is a valid Studioroom.ai API/MCP token",
          },
          { status: 502 },
        );
      }
      return NextResponse.json({ ok: true, usage: json, transport: "mcp" });
    }

    const result = await studioroomFetch({ path });
    if (!result.ok) {
      return NextResponse.json(
        {
          error: "Studioroom usage request failed",
          status: result.status,
          detail: result.json,
        },
        { status: 502 },
      );
    }
    return NextResponse.json({ ok: true, usage: result.json });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Usage failed" },
      { status: 500 },
    );
  }
}
