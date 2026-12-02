/**
 * Forge capability tags — public surface only.
 * Vendor backends stay server-side; never name them in product copy.
 */

export const CAPABILITY_TAGS = [
  "image",
  "data",
  "id",
  "context",
  "video",
  "spark",
  "deep",
  "signal",
  "rank",
  "crawl",
] as const;

export type CapabilityTag = (typeof CAPABILITY_TAGS)[number];

export type CapabilityDef = {
  tag: CapabilityTag;
  label: string;
  description: string;
  envKey: string;
  envBase: string;
  defaultBase: string;
  /** Extra env required for some actions (e.g. search engine id). */
  extraEnv?: string[];
  actions: string[];
};

export const CAPABILITIES: Record<CapabilityTag, CapabilityDef> = {
  image: {
    tag: "image",
    label: "Forge Image",
    description: "AI image generation",
    envKey: "FORGE_IMAGE_API_KEY",
    envBase: "FORGE_IMAGE_API_BASE",
    defaultBase: "https://app.studioroom.ai",
    actions: ["generate"],
  },
  data: {
    tag: "data",
    label: "Forge Data",
    description: "Company search and enrichment",
    envKey: "FORGE_DATA_API_KEY",
    envBase: "FORGE_DATA_API_BASE",
    defaultBase: "https://treg.to",
    actions: ["search", "enrich"],
  },
  id: {
    tag: "id",
    label: "Forge ID",
    description: "Discover, inspect, and run data endpoints",
    envKey: "FORGE_ID_API_KEY",
    envBase: "FORGE_ID_API_BASE",
    defaultBase: "https://api.monid.ai",
    actions: ["whoami", "discover", "inspect", "run", "balance"],
  },
  context: {
    tag: "context",
    label: "Forge Context",
    description: "Web scrape, search, answers, company search",
    envKey: "FORGE_CONTEXT_API_KEY",
    envBase: "FORGE_CONTEXT_API_BASE",
    defaultBase: "https://api.context.dev",
    actions: ["scrape", "search", "answers", "company_search"],
  },
  video: {
    tag: "video",
    label: "Forge Video",
    description: "Video search",
    envKey: "FORGE_VIDEO_API_KEY",
    envBase: "FORGE_VIDEO_API_BASE",
    defaultBase: "https://www.googleapis.com/youtube/v3",
    actions: ["search"],
  },
  spark: {
    tag: "spark",
    label: "Forge Spark",
    description: "General LLM chat completions",
    envKey: "FORGE_SPARK_API_KEY",
    envBase: "FORGE_SPARK_API_BASE",
    defaultBase: "https://api.openai.com/v1",
    actions: ["chat"],
  },
  deep: {
    tag: "deep",
    label: "Forge Deep",
    description: "Reasoning LLM chat completions",
    envKey: "FORGE_DEEP_API_KEY",
    envBase: "FORGE_DEEP_API_BASE",
    defaultBase: "https://api.deepseek.com",
    actions: ["chat"],
  },
  signal: {
    tag: "signal",
    label: "Forge Signal",
    description: "Typed decisions / signals over state",
    envKey: "FORGE_SIGNAL_API_KEY",
    envBase: "FORGE_SIGNAL_API_BASE",
    defaultBase: "https://jevtypesafe.org",
    actions: ["decide"],
  },
  rank: {
    tag: "rank",
    label: "Forge Rank",
    description: "SEO / page metrics and optional web search",
    envKey: "FORGE_RANK_API_KEY",
    envBase: "FORGE_RANK_API_BASE",
    defaultBase: "https://www.googleapis.com",
    extraEnv: ["FORGE_RANK_CX"],
    actions: ["pagespeed", "search"],
  },
  crawl: {
    tag: "crawl",
    label: "Forge Crawl",
    description: "Scrape a URL to markdown / structured content",
    envKey: "FORGE_CRAWL_API_KEY",
    envBase: "FORGE_CRAWL_API_BASE",
    defaultBase: "https://api.firecrawl.dev",
    actions: ["scrape", "search"],
  },
};

export function isCapabilityTag(value: string): value is CapabilityTag {
  return (CAPABILITY_TAGS as readonly string[]).includes(value);
}

export function capabilityApiKey(tag: CapabilityTag): string {
  const def = CAPABILITIES[tag];
  const primary = process.env[def.envKey]?.trim() || "";
  if (primary) return primary;
  // Legacy #image alias
  if (tag === "image") {
    return (
      process.env.STUDIOROOM_API_KEY?.trim() ||
      process.env.STUDIOROOM_API_KEYS?.split(/[\n,]+/)[0]?.trim() ||
      ""
    );
  }
  return "";
}

export function capabilityConfigured(tag: CapabilityTag): boolean {
  if (tag === "image") {
    return Boolean(
      capabilityApiKey("image") ||
        process.env.FORGE_IMAGE_API_KEYS?.trim() ||
        process.env.STUDIOROOM_API_KEYS?.trim(),
    );
  }
  return Boolean(capabilityApiKey(tag));
}

export function capabilityBase(tag: CapabilityTag): string {
  const def = CAPABILITIES[tag];
  const fromEnv = process.env[def.envBase]?.trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  if (tag === "image") {
    return (
      process.env.STUDIOROOM_API_BASE?.trim().replace(/\/$/, "") ||
      def.defaultBase
    );
  }
  return def.defaultBase;
}

export function listCapabilityStatus() {
  return CAPABILITY_TAGS.map((tag) => {
    const def = CAPABILITIES[tag];
    const configured = capabilityConfigured(tag);
    const extras: Record<string, boolean> = {};
    for (const name of def.extraEnv || []) {
      extras[name] = Boolean(process.env[name]?.trim());
    }
    return {
      tag: `#${tag}` as const,
      id: tag,
      label: def.label,
      description: def.description,
      configured,
      mode: configured ? ("live" as const) : ("off" as const),
      actions: def.actions,
      extras: Object.keys(extras).length ? extras : undefined,
    };
  });
}

/** Detect #tag mentions or capability-intent phrases in user text. */
export function mentionedCapabilityTags(text: string): string[] {
  const t = text || "";
  const found = new Set<string>();
  for (const m of t.matchAll(/#([a-z]+)\b/gi)) {
    found.add(m[1]!.toLowerCase());
  }
  if (/\bcompan(?:y|ies)\s+(?:search|enrich|list|data)\b/i.test(t)) {
    found.add("data");
  }
  if (/\benrich\s+(?:compan|domain)/i.test(t)) found.add("data");
  if (/\bscrape\b|\bcrawl\b/i.test(t)) found.add("crawl");
  if (/\byoutube\b|\bvideo\s+search\b/i.test(t)) found.add("video");
  if (/\bpagespeed\b|\bseo\s+score\b|\branking\b/i.test(t)) found.add("rank");
  return [...found];
}
