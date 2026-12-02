import { NextResponse } from "next/server";
import { listCapabilityStatus } from "@/lib/capabilities";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public-ish status of Forge #capabilities (no secrets). */
export async function GET() {
  const capabilities = listCapabilityStatus();
  return NextResponse.json({
    ok: true,
    capabilities,
    live: capabilities.filter((c) => c.configured).map((c) => c.tag),
    off: capabilities.filter((c) => !c.configured).map((c) => c.tag),
  });
}
