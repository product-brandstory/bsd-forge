/** Strip known backend vendor names from user/agent-facing text. */
const VENDOR_PATTERNS: Array<[RegExp, string]> = [
  [/\bstudioroom\.?ai\b/gi, "Forge Image"],
  [/\bstudioroom\b/gi, "Forge Image"],
  [/\btreg\.to\b/gi, "Forge Data"],
  [/\btreg\b/gi, "Forge Data"],
  [/\bmonid\.ai\b/gi, "Forge ID"],
  [/\bmonid\b/gi, "Forge ID"],
  [/\bcontext\.dev\b/gi, "Forge Context"],
  [/\bcontextdev\b/gi, "Forge Context"],
  [/\byoutube data api\b/gi, "Forge Video"],
  [/\bgoogleapis\.com\/youtube\b/gi, "Forge Video"],
  [/\bopenai\b/gi, "Forge Spark"],
  [/\bdeepseek\b/gi, "Forge Deep"],
  [/\bjevtypesafe\b/gi, "Forge Signal"],
  [/\btypesafe\.ai\b/gi, "Forge Signal"],
  [/\bjev\b/gi, "Forge Signal"],
  [/\bsearch console\b/gi, "Forge Rank"],
  [/\bpagespeed\b/gi, "Forge Rank"],
  [/\bfirecrawl\b/gi, "Forge Crawl"],
  [/\bfirecrawl\.dev\b/gi, "Forge Crawl"],
];

export function sanitizeCapabilityText(text: string): string {
  let out = text;
  for (const [re, replacement] of VENDOR_PATTERNS) {
    out = out.replace(re, replacement);
  }
  return out;
}

export function sanitizeCapabilityError(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "Capability request failed";
  return sanitizeCapabilityText(raw).slice(0, 400);
}
