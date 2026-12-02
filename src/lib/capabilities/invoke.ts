import { generateStudioroomImage, studioroomConfigured } from "@/lib/studioroom";
import {
  type CapabilityTag,
  CAPABILITIES,
  capabilityApiKey,
  capabilityBase,
  capabilityConfigured,
} from "@/lib/capabilities/registry";
import { sanitizeCapabilityError } from "@/lib/capabilities/sanitize";

export type CapabilityInvokeInput = {
  tag: CapabilityTag;
  action?: string;
  /** Free-form payload; each capability reads the fields it needs. */
  input?: Record<string, unknown>;
};

export type CapabilityInvokeResult = {
  ok: true;
  tag: `#${CapabilityTag}`;
  action: string;
  data: unknown;
};

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function asNumber(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

async function upstreamJson(opts: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  tag: CapabilityTag;
}): Promise<unknown> {
  const res = await fetch(opts.url, {
    method: opts.method || (opts.body != null ? "POST" : "GET"),
    headers: {
      Accept: "application/json",
      ...(opts.body != null ? { "Content-Type": "application/json" } : {}),
      ...opts.headers,
    },
    body: opts.body != null ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 2000) };
  }

  if (!res.ok) {
    const msg =
      (json as { error?: { message?: string }; message?: string; error_description?: string } | null)
        ?.error?.message ||
      (json as { message?: string } | null)?.message ||
      (json as { error_description?: string } | null)?.error_description ||
      (typeof (json as { error?: unknown } | null)?.error === "string"
        ? String((json as { error: string }).error)
        : null) ||
      text.slice(0, 240) ||
      `HTTP ${res.status}`;
    const err = new Error(`#${opts.tag} failed: ${msg}`);
    (err as Error & { status: number }).status = res.status;
    throw err;
  }

  return json;
}

async function invokeImage(
  action: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  if (!studioroomConfigured()) {
    throw new Error("#image is not configured");
  }
  if (action !== "generate") {
    throw new Error(`#image unsupported action: ${action}`);
  }
  const prompt = asString(input.prompt) || asString(input.q);
  if (!prompt) throw new Error("#image generate requires prompt");
  return generateStudioroomImage(prompt);
}

async function invokeData(
  action: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const key = capabilityApiKey("data");
  if (!key) throw new Error("#data is not configured");
  const base = capabilityBase("data");
  const headers = {
    "X-Treg-Token": key,
    Authorization: `Bearer ${key}`,
  };

  if (action === "search") {
    const body = {
      q: asString(input.q) || asString(input.query),
      name: asString(input.name),
      industry: asString(input.industry),
      technology: asString(input.technology),
      domain: asString(input.domain),
      country: asString(input.country),
      limit: asNumber(input.limit, 5),
      cursor: asString(input.cursor),
    };
    if (
      !body.q &&
      !body.name &&
      !body.industry &&
      !body.technology &&
      !body.domain
    ) {
      throw new Error(
        "#data search requires q, name, industry, technology, or domain",
      );
    }
    return upstreamJson({
      tag: "data",
      url: `${base}/call/treg.companies.search`,
      headers,
      body,
    });
  }

  if (action === "enrich") {
    const body = {
      domain: asString(input.domain),
      website: asString(input.website),
      name: asString(input.name),
      linkedin_url: asString(input.linkedin_url),
      linkedin_handle: asString(input.linkedin_handle),
      email: asString(input.email),
    };
    if (
      !body.domain &&
      !body.website &&
      !body.name &&
      !body.linkedin_url &&
      !body.linkedin_handle &&
      !body.email
    ) {
      throw new Error(
        "#data enrich requires domain, website, name, linkedin_url, linkedin_handle, or email",
      );
    }
    return upstreamJson({
      tag: "data",
      url: `${base}/call/treg.companies.enrich`,
      headers,
      body,
    });
  }

  throw new Error(`#data unsupported action: ${action}`);
}

async function invokeId(
  action: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const key = capabilityApiKey("id");
  if (!key) throw new Error("#id is not configured");
  const base = capabilityBase("id");
  const headers = { Authorization: `Bearer ${key}` };

  if (action === "whoami") {
    return upstreamJson({
      tag: "id",
      url: `${base}/v1/auth/whoami`,
      headers,
    });
  }
  if (action === "balance") {
    return upstreamJson({
      tag: "id",
      url: `${base}/v1/wallet/balance`,
      headers,
    });
  }
  if (action === "discover") {
    const query = asString(input.query) || asString(input.q);
    if (!query) throw new Error("#id discover requires query");
    return upstreamJson({
      tag: "id",
      url: `${base}/v1/discover`,
      headers,
      body: {
        query,
        limit: asNumber(input.limit, 5),
        minScore:
          typeof input.minScore === "number" ? input.minScore : undefined,
      },
    });
  }
  if (action === "inspect") {
    const provider = asString(input.provider);
    const endpoint = asString(input.endpoint);
    if (!provider || !endpoint) {
      throw new Error("#id inspect requires provider and endpoint");
    }
    return upstreamJson({
      tag: "id",
      url: `${base}/v1/inspect`,
      headers,
      body: { provider, endpoint },
    });
  }
  if (action === "run") {
    const provider = asString(input.provider);
    const endpoint = asString(input.endpoint);
    if (!provider || !endpoint) {
      throw new Error("#id run requires provider and endpoint");
    }
    return upstreamJson({
      tag: "id",
      url: `${base}/v1/run`,
      headers,
      body: {
        provider,
        endpoint,
        input:
          input.input && typeof input.input === "object"
            ? input.input
            : undefined,
      },
    });
  }

  throw new Error(`#id unsupported action: ${action}`);
}

async function invokeContext(
  action: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const key = capabilityApiKey("context");
  if (!key) throw new Error("#context is not configured");
  const base = capabilityBase("context");
  const headers = { Authorization: `Bearer ${key}` };

  if (action === "scrape") {
    const url = asString(input.url);
    if (!url) throw new Error("#context scrape requires url");
    return upstreamJson({
      tag: "context",
      url: `${base}/v1/web/scrape`,
      headers,
      body: {
        url,
        formats:
          input.formats && typeof input.formats === "object"
            ? input.formats
            : { markdown: true },
        sharedParams:
          input.sharedParams && typeof input.sharedParams === "object"
            ? input.sharedParams
            : { mainContentOnly: true },
      },
    });
  }
  if (action === "search") {
    const query = asString(input.query) || asString(input.q);
    if (!query) throw new Error("#context search requires query");
    return upstreamJson({
      tag: "context",
      url: `${base}/v1/web/search`,
      headers,
      body: { query, ...(typeof input.limit === "number" ? { limit: input.limit } : {}) },
    });
  }
  if (action === "answers") {
    const task = asString(input.task) || asString(input.query) || asString(input.q);
    if (!task) throw new Error("#context answers requires task");
    return upstreamJson({
      tag: "context",
      url: `${base}/v1/web/answers`,
      headers,
      body: {
        task,
        ...(input.json_format != null ? { json_format: input.json_format } : {}),
        ...(input.jsonFormat != null ? { json_format: input.jsonFormat } : {}),
      },
    });
  }
  if (action === "company_search") {
    const query = asString(input.query) || asString(input.q);
    if (!query) throw new Error("#context company_search requires query");
    return upstreamJson({
      tag: "context",
      url: `${base}/v1/company/search`,
      headers,
      body: { query },
    });
  }

  throw new Error(`#context unsupported action: ${action}`);
}

async function invokeVideo(
  action: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const key = capabilityApiKey("video");
  if (!key) throw new Error("#video is not configured");
  if (action !== "search") throw new Error(`#video unsupported action: ${action}`);
  const q = asString(input.q) || asString(input.query);
  if (!q) throw new Error("#video search requires q");
  const base = capabilityBase("video");
  const maxResults = Math.min(50, Math.max(1, asNumber(input.limit, 5)));
  const type = asString(input.type) || "video";
  const url = new URL(`${base}/search`);
  url.searchParams.set("part", "snippet");
  url.searchParams.set("q", q);
  url.searchParams.set("type", type);
  url.searchParams.set("maxResults", String(maxResults));
  url.searchParams.set("key", key);
  return upstreamJson({ tag: "video", url: url.toString() });
}

async function invokeLlm(
  tag: "spark" | "deep",
  action: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const key = capabilityApiKey(tag);
  if (!key) throw new Error(`#${tag} is not configured`);
  if (action !== "chat") throw new Error(`#${tag} unsupported action: ${action}`);

  const base = capabilityBase(tag);
  const defaultModel =
    tag === "deep"
      ? process.env.FORGE_DEEP_MODEL?.trim() || "deepseek-chat"
      : process.env.FORGE_SPARK_MODEL?.trim() || "gpt-4o-mini";
  const model = asString(input.model) || defaultModel;

  let messages = input.messages;
  if (!Array.isArray(messages)) {
    const prompt =
      asString(input.prompt) || asString(input.q) || asString(input.query);
    if (!prompt) throw new Error(`#${tag} chat requires messages or prompt`);
    messages = [{ role: "user", content: prompt }];
  }

  const body: Record<string, unknown> = {
    model,
    messages,
    stream: false,
  };
  if (typeof input.temperature === "number") body.temperature = input.temperature;
  if (typeof input.max_tokens === "number") body.max_tokens = input.max_tokens;

  return upstreamJson({
    tag,
    url: `${base}/chat/completions`,
    headers: { Authorization: `Bearer ${key}` },
    body,
  });
}

async function invokeSignal(
  action: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const key = capabilityApiKey("signal");
  if (!key) throw new Error("#signal is not configured");
  if (action !== "decide") {
    throw new Error(`#signal unsupported action: ${action}`);
  }
  const state = asString(input.state);
  if (!state) throw new Error("#signal decide requires state");
  const questions =
    input.questions && typeof input.questions === "object"
      ? input.questions
      : {
          verdict: {
            type: "choice",
            instructions: asString(input.instructions) || "Decide the best next step.",
            criteria: {
              yes: "proceed",
              no: "do not proceed",
              maybe: "needs more info",
            },
          },
        };

  const base = capabilityBase("signal");
  return upstreamJson({
    tag: "signal",
    url: `${base}/api/v1/decide`,
    headers: { Authorization: `Bearer ${key}` },
    body: {
      state,
      questions,
      ...(asString(input.model) ? { model: asString(input.model) } : {}),
    },
  });
}

async function invokeRank(
  action: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const key = capabilityApiKey("rank");
  if (!key) throw new Error("#rank is not configured");
  const base = capabilityBase("rank");

  if (action === "pagespeed" || (!action && asString(input.url))) {
    const target = asString(input.url);
    if (!target) throw new Error("#rank pagespeed requires url");
    const strategy = asString(input.strategy) || "mobile";
    const url = new URL(`${base}/pagespeedonline/v5/runPagespeed`);
    url.searchParams.set("url", target);
    url.searchParams.set("strategy", strategy);
    url.searchParams.set("key", key);
    return upstreamJson({ tag: "rank", url: url.toString() });
  }

  if (action === "search") {
    const q = asString(input.q) || asString(input.query);
    if (!q) throw new Error("#rank search requires q");
    const cx = process.env.FORGE_RANK_CX?.trim();
    if (!cx) {
      throw new Error(
        "#rank search requires FORGE_RANK_CX (Programmable Search Engine id)",
      );
    }
    const url = new URL(`${base}/customsearch/v1`);
    url.searchParams.set("key", key);
    url.searchParams.set("cx", cx);
    url.searchParams.set("q", q);
    if (typeof input.num === "number") {
      url.searchParams.set("num", String(Math.min(10, Math.max(1, input.num))));
    }
    return upstreamJson({ tag: "rank", url: url.toString() });
  }

  throw new Error(`#rank unsupported action: ${action}`);
}

async function invokeCrawl(
  action: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const key = capabilityApiKey("crawl");
  if (!key) throw new Error("#crawl is not configured");
  const base = capabilityBase("crawl");
  const headers = { Authorization: `Bearer ${key}` };

  if (action === "scrape") {
    const url = asString(input.url);
    if (!url) throw new Error("#crawl scrape requires url");
    return upstreamJson({
      tag: "crawl",
      url: `${base}/v2/scrape`,
      headers,
      body: {
        url,
        formats: Array.isArray(input.formats) ? input.formats : ["markdown"],
        ...(typeof input.onlyMainContent === "boolean"
          ? { onlyMainContent: input.onlyMainContent }
          : { onlyMainContent: true }),
      },
    });
  }
  if (action === "search") {
    const query = asString(input.query) || asString(input.q);
    if (!query) throw new Error("#crawl search requires query");
    return upstreamJson({
      tag: "crawl",
      url: `${base}/v2/search`,
      headers,
      body: {
        query,
        limit: asNumber(input.limit, 5),
      },
    });
  }

  throw new Error(`#crawl unsupported action: ${action}`);
}

function defaultAction(tag: CapabilityTag): string {
  return CAPABILITIES[tag].actions[0]!;
}

export async function invokeCapability(
  opts: CapabilityInvokeInput,
): Promise<CapabilityInvokeResult> {
  const tag = opts.tag;
  if (!capabilityConfigured(tag)) {
    throw new Error(`#${tag} is not configured`);
  }

  const action = (opts.action || defaultAction(tag)).trim().toLowerCase();
  const input = opts.input && typeof opts.input === "object" ? opts.input : {};

  try {
    let data: unknown;
    switch (tag) {
      case "image":
        data = await invokeImage(action, input);
        break;
      case "data":
        data = await invokeData(action, input);
        break;
      case "id":
        data = await invokeId(action, input);
        break;
      case "context":
        data = await invokeContext(action, input);
        break;
      case "video":
        data = await invokeVideo(action, input);
        break;
      case "spark":
        data = await invokeLlm("spark", action, input);
        break;
      case "deep":
        data = await invokeLlm("deep", action, input);
        break;
      case "signal":
        data = await invokeSignal(action, input);
        break;
      case "rank":
        data = await invokeRank(action, input);
        break;
      case "crawl":
        data = await invokeCrawl(action, input);
        break;
      default: {
        const _exhaustive: never = tag;
        throw new Error(`Unknown capability: ${_exhaustive}`);
      }
    }

    return {
      ok: true,
      tag: `#${tag}`,
      action,
      data,
    };
  } catch (err) {
    throw new Error(sanitizeCapabilityError(err));
  }
}
