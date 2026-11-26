import { NextResponse } from "next/server";
import { agentMode } from "@/lib/agent-service";
import { accessPasswordConfigured, isHosted } from "@/lib/hosted";
import { projectsRoot } from "@/lib/paths";
import { studioroomMode } from "@/lib/studioroom";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    product: "Forge",
    agentMode: agentMode(),
    studioroomMode: studioroomMode(),
    hosted: isHosted(),
    authRequired: accessPasswordConfigured(),
    projectsRoot: projectsRoot(),
    node: process.version,
  });
}
