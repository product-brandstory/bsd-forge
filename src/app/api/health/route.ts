import { NextResponse } from "next/server";
import { agentMode } from "@/lib/agent-service";
import { authRequired } from "@/lib/auth";
import { listCapabilityStatus } from "@/lib/capabilities";
import { isHosted } from "@/lib/hosted";
import { projectsRoot } from "@/lib/paths";
import { studioroomMode } from "@/lib/studioroom";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const capabilities = listCapabilityStatus();
  return NextResponse.json({
    ok: true,
    product: "Forge",
    agentMode: agentMode(),
    studioroomMode: studioroomMode(),
    capabilities: {
      live: capabilities.filter((c) => c.configured).map((c) => c.tag),
      off: capabilities.filter((c) => !c.configured).map((c) => c.tag),
    },
    hosted: isHosted(),
    authRequired: authRequired(),
    saas: process.env.FORGE_SAAS !== "0" && process.env.FORGE_SAAS !== "false",
    projectsRoot: projectsRoot(),
    node: process.version,
  });
}
