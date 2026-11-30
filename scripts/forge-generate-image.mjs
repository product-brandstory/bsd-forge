#!/usr/bin/env node
/**
 * Forge Studioroom generate helper for project agents.
 * Always goes through Forge so image credits + studio preview stay accurate.
 *
 * Usage:
 *   node scripts/forge-generate-image.mjs \
 *     --project <id> --run <runId> --origin http://127.0.0.1:3000 \
 *     --prompt "..." --filename assets/sections/hero.jpg
 */
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    project: { type: "string" },
    run: { type: "string" },
    origin: { type: "string", default: "http://127.0.0.1:3000" },
    prompt: { type: "string" },
    filename: { type: "string" },
  },
  strict: true,
});

const project = values.project?.trim();
const run = values.run?.trim();
const origin = (values.origin || "http://127.0.0.1:3000").replace(/\/$/, "");
const prompt = values.prompt?.trim();
const filename = values.filename?.trim();

if (!project || !run || !prompt) {
  console.error(
    JSON.stringify({
      ok: false,
      error: "Required: --project --run --prompt [--filename] [--origin]",
    }),
  );
  process.exit(1);
}

const url = `${origin}/api/projects/${encodeURIComponent(project)}/studioroom/generate`;
const res = await fetch(url, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Forge-Run-Id": run,
  },
  body: JSON.stringify({
    prompt,
    ...(filename ? { filename } : {}),
  }),
});

const text = await res.text();
let json;
try {
  json = JSON.parse(text);
} catch {
  json = { ok: false, error: text || `HTTP ${res.status}` };
}

if (!res.ok || !json?.ok) {
  console.error(JSON.stringify(json, null, 2));
  process.exit(1);
}

console.log(JSON.stringify(json, null, 2));
