import { NextResponse } from "next/server";
import {
  studioroomApiBase,
  studioroomConfigured,
  studioroomMode,
} from "@/lib/studioroom";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    configured: studioroomConfigured(),
    mode: studioroomMode(),
    apiBase: studioroomConfigured() ? studioroomApiBase() : null,
  });
}
