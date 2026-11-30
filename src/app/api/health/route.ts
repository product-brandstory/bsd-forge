import { NextResponse } from "next/server";
import { agentMode } from "@/lib/agent-service";
import { authRequired } from "@/lib/auth";
import { isHosted } from "@/lib/hosted";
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
    authRequired: authRequired(),
    saas: process.env.FORGE_SAAS !== "0" && process.env.FORGE_SAAS !== "false",
    projectsRoot: projectsRoot(),
    node: process.version,
  });
}
