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
    const result = await studioroomFetch({ path: studioroomUsagePath() });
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
