export type ForgeModelOption = {
  id: string;
  displayName: string;
};

/** Used when CURSOR_API_KEY is missing or models.list fails. */
export const FALLBACK_MODELS: ForgeModelOption[] = [
  { id: "composer-2.5", displayName: "Composer 2.5" },
  { id: "claude-4.5-sonnet", displayName: "Claude 4.5 Sonnet" },
  { id: "claude-4.6-opus", displayName: "Claude 4.6 Opus" },
  { id: "gpt-5.2", displayName: "GPT-5.2" },
  { id: "gemini-3-flash", displayName: "Gemini 3 Flash" },
];

export function defaultModelId() {
  return process.env.FORGE_MODEL_ID?.trim() || FALLBACK_MODELS[0]!.id;
}

export async function listForgeModels(): Promise<ForgeModelOption[]> {
  const apiKey = process.env.CURSOR_API_KEY?.trim();
  if (!apiKey) return FALLBACK_MODELS;

  try {
    const { Cursor } = await import("@cursor/sdk");
    const listed = await Cursor.models.list({ apiKey });
    const models = (listed ?? [])
      .map((item) => ({
        id: item.id,
        displayName: item.displayName || item.id,
      }))
      .filter((m) => Boolean(m.id));

    if (!models.length) return FALLBACK_MODELS;

    const preferred = defaultModelId();
    if (!models.some((m) => m.id === preferred)) {
      models.unshift({
        id: preferred,
        displayName: preferred,
      });
    }
    return models;
  } catch {
    return FALLBACK_MODELS;
  }
}
