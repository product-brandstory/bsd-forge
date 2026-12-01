export type ForgeModelOption = {
  id: string;
  displayName: string;
  /** Agent credits charged per chat send with this model. */
  creditCost: number;
};

/** Used when CURSOR_API_KEY is missing or models.list fails. */
export const FALLBACK_MODELS: ForgeModelOption[] = [
  { id: "auto", displayName: "Auto", creditCost: 1 },
  { id: "composer-2.5", displayName: "Composer 2.5", creditCost: 1 },
  { id: "claude-4.5-sonnet", displayName: "Claude 4.5 Sonnet", creditCost: 2 },
  { id: "claude-4.6-opus", displayName: "Claude 4.6 Opus", creditCost: 3 },
  { id: "gpt-5.2", displayName: "GPT-5.2", creditCost: 2 },
  { id: "gemini-3-flash", displayName: "Gemini 3 Flash", creditCost: 1 },
];

export function defaultModelId() {
  return process.env.FORGE_MODEL_ID?.trim() || "composer-2.5";
}

/**
 * Relative Forge agent-credit cost per send.
 * Cheaper/faster models = 1, mid = 2, flagship = 3.
 */
export function modelCreditCost(modelId: string): number {
  const id = (modelId || "").trim().toLowerCase();
  if (!id) return 1;

  if (
    /\b(opus|o1|o3|ultra|max)\b/.test(id) ||
    id.includes("opus") ||
    id.includes("ultra")
  ) {
    return 3;
  }

  if (
    id === "auto" ||
    id.includes("composer") ||
    id.includes("flash") ||
    id.includes("haiku") ||
    id.includes("mini") ||
    id.includes("nano") ||
    /grok-4\.6/.test(id)
  ) {
    return 1;
  }

  if (
    id.includes("sonnet") ||
    id.includes("gpt-5") ||
    id.includes("grok") ||
    id.includes("claude") ||
    id.includes("gemini")
  ) {
    return 2;
  }

  return 2;
}

function titleCaseModelName(name: string) {
  const t = name.trim();
  if (!t) return t;
  if (t.toLowerCase() === "auto") return "Auto";
  return t;
}

function dedupeModels(models: ForgeModelOption[]): ForgeModelOption[] {
  const byKey = new Map<string, ForgeModelOption>();
  for (const model of models) {
    const key = model.id.trim().toLowerCase();
    if (!key) continue;
    const next: ForgeModelOption = {
      id: key === "auto" ? "auto" : model.id.trim(),
      displayName: titleCaseModelName(model.displayName || model.id),
      creditCost: model.creditCost || modelCreditCost(model.id),
    };
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, next);
      continue;
    }
    // Prefer the nicer display name (has uppercase / spaces).
    const preferNext =
      next.displayName !== next.id &&
      (existing.displayName === existing.id ||
        next.displayName.length >= existing.displayName.length);
    if (preferNext) byKey.set(key, { ...existing, ...next, id: existing.id });
  }
  return Array.from(byKey.values());
}

export async function listForgeModels(): Promise<ForgeModelOption[]> {
  const { cursorConfigured, withCursorApiKeyFailover } = await import(
    "@/lib/api-key-pool"
  );
  if (!cursorConfigured()) return FALLBACK_MODELS;

  try {
    const { Cursor } = await import("@cursor/sdk");
    const listed = await withCursorApiKeyFailover((apiKey) =>
      Cursor.models.list({ apiKey }),
    );
    const models = dedupeModels(
      (listed ?? [])
        .map((item) => {
          const id = (item.id || "").trim();
          return {
            id,
            displayName: titleCaseModelName(item.displayName || id),
            creditCost: modelCreditCost(id),
          };
        })
        .filter((m) => Boolean(m.id)),
    );

    if (!models.length) return FALLBACK_MODELS;

    const preferred = defaultModelId();
    if (!models.some((m) => m.id.toLowerCase() === preferred.toLowerCase())) {
      models.unshift({
        id: preferred,
        displayName: titleCaseModelName(preferred),
        creditCost: modelCreditCost(preferred),
      });
    }
    return models;
  } catch {
    return FALLBACK_MODELS;
  }
}
