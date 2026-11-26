import { NextResponse } from "next/server";
import { defaultModelId, listForgeModels } from "@/lib/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const models = await listForgeModels();
  return NextResponse.json({
    models,
    defaultModelId: defaultModelId(),
  });
}
