import {
  CAPABILITIES,
  type CapabilityTag,
  isCapabilityTag,
  listCapabilityStatus,
  mentionedCapabilityTags,
} from "@/lib/capabilities/registry";

/**
 * Brief agents on live Forge #capabilities and how to call them via the
 * project proxy (never vendor APIs / keys directly).
 */
export function forgeCapabilitiesAgentHint(opts: {
  projectId: string;
  origin: string;
  forgeRunId?: string;
  prompt: string;
  description?: string;
}): string {
  const status = listCapabilityStatus();
  const live = status.filter((c) => c.configured);
  const off = status.filter((c) => !c.configured);

  const mentioned = new Set([
    ...mentionedCapabilityTags(opts.prompt),
    ...mentionedCapabilityTags(opts.description || ""),
  ]);

  const lines: string[] = [
    "FORGE CAPABILITIES (use #tags only — never name vendor backends or paste API keys):",
    live.length
      ? `Live: ${live.map((c) => c.tag).join(", ")}`
      : "Live: (none configured on this server)",
    off.length ? `Off: ${off.map((c) => c.tag).join(", ")}` : "",
    "When the user asks for company data, scrape, video search, LLM assist, SEO metrics, etc., CALL the matching live #tag via Forge — do not invent local/static stand-ins if that tag is live.",
  ];

  if (opts.forgeRunId && live.length) {
    const base = `${opts.origin}/api/projects/${opts.projectId}/capabilities`;
    lines.push(
      "Call pattern (shell, one request):",
      `curl -sS -X POST '${base}/TAG' -H 'Content-Type: application/json' -H 'X-Forge-Run-Id: ${opts.forgeRunId}' -d '{"action":"ACTION","input":{...}}'`,
      "Replace TAG with data|id|context|video|spark|deep|signal|rank|crawl (no #). For #image prefer the dedicated studioroom/generate path when generating billed images.",
    );

    const focusTags = [...mentioned].filter(
      (t): t is CapabilityTag => isCapabilityTag(t) && CAPABILITIES[t] != null,
    );
    const toShow =
      focusTags.length > 0
        ? focusTags
        : (["data", "crawl", "context"] as CapabilityTag[]).filter((t) =>
            live.some((c) => c.id === t),
          );

    for (const tag of toShow.slice(0, 4)) {
      if (!live.some((c) => c.id === tag)) continue;
      const def = CAPABILITIES[tag];
      lines.push(
        `${def.label} (#${tag}) actions: ${def.actions.join(", ")}. Example: POST ${base}/${tag} with {"action":"${def.actions[0]}","input":{...}}`,
      );
    }

    if (mentioned.has("data") && live.some((c) => c.id === "data")) {
      lines.push(
        '#data search example input: {"q":"marketing agencies","limit":5}  |  enrich: {"domain":"stripe.com"}',
      );
    }
    if (mentioned.has("crawl") && live.some((c) => c.id === "crawl")) {
      lines.push('#crawl scrape example input: {"url":"https://example.com"}');
    }
  } else if (!opts.forgeRunId) {
    lines.push(
      "Capability proxy needs an active Forge run id header; if curl fails auth, fall back to workspace-only work and say the capability call could not be authenticated.",
    );
  }

  const missingRequested = [...mentioned].filter(
    (t) => isCapabilityTag(t) && !live.some((c) => c.id === t),
  );
  if (missingRequested.length) {
    lines.push(
      `Requested but not configured: ${missingRequested.map((t) => `#${t}`).join(", ")} — tell the user those tags need keys on the Forge server.`,
    );
  }

  return lines.filter(Boolean).join("\n");
}
