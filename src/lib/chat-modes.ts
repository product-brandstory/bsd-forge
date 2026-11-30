export type ForgeChatMode = "agent" | "ask" | "decide";

export const FORGE_CHAT_MODES: {
  id: ForgeChatMode;
  label: string;
  description: string;
}[] = [
  {
    id: "agent",
    label: "Agent",
    description: "Build and edit in the workspace",
  },
  {
    id: "ask",
    label: "Ask",
    description: "Answer questions without editing",
  },
  {
    id: "decide",
    label: "Decide",
    description: "Clarify needs, then agree the plan",
  },
];

/** Default for new projects / first open. */
export const DEFAULT_CHAT_MODE: ForgeChatMode = "decide";

export function isForgeChatMode(value: unknown): value is ForgeChatMode {
  return value === "agent" || value === "ask" || value === "decide";
}

/** Map legacy stored modes into the current three. */
export function normalizeForgeChatMode(value: unknown): ForgeChatMode {
  if (isForgeChatMode(value)) return value;
  if (value === "plan") return "decide";
  if (value === "debug" || value === "multitask") return "agent";
  return DEFAULT_CHAT_MODE;
}

/** SDK only accepts agent | plan — Decide uses plan so it won't rush edits. */
export function sdkModeFor(mode: ForgeChatMode): "agent" | "plan" {
  return mode === "decide" ? "plan" : "agent";
}

/**
 * If the user is still on Decide but clearly asks to start building,
 * promote to Agent so the agreed plan executes with full chat context.
 */
export function effectiveChatMode(
  mode: ForgeChatMode,
  message: string,
): ForgeChatMode {
  if (mode !== "decide") return mode;
  const t = (message || "").trim();
  if (
    /^(proceed|yes[,.]?\s*proceed|build\s*it|start\s*building|go\s*ahead|looks\s*good[,.]?\s*(build|proceed)|implement\s*(it|now)|do\s*it|switch\s+to\s+agent|select\s+agent|agent\s+and\s+proceed)\b/i.test(
      t,
    ) ||
    /\b(proceed\s+with\s+(agent|implementation)|start\s+implementation)\b/i.test(
      t,
    )
  ) {
    return "agent";
  }
  return mode;
}

export function modePromptHint(mode: ForgeChatMode): string {
  switch (mode) {
    case "decide":
      return [
        "Mode: Decide (discovery + design — NOT implementation).",
        "Flow you must follow:",
        "1) Ask clarifying questions in short batches until the request is clear (audience, pages, brand, stack, scope, content, constraints).",
        "2) Wait for answers — do not invent missing requirements.",
        "3) When clear enough, present a concrete decision summary: goals, pages/sections, information architecture / user flow, tech approach, and what will be built first.",
        "4) REQUIRED closing — every ready-to-build reply MUST end with this call-to-action (adapt wording slightly but keep the meaning):",
        '"To start building, switch the mode to Agent (or select Agent) and reply proceed — I will implement from this agreed plan."',
        "Also offer: if they still have doubts, they can answer more questions here in Decide.",
        "Do NOT create, edit, or delete project files. Do NOT run installs or servers. Do NOT start coding yet.",
        "Keep the summary concrete so Agent mode can execute without re-asking the same questions.",
      ].join(" ");
    case "ask":
      return [
        "Mode: Ask.",
        "Answer questions and explain code, architecture, or the Decide plan.",
        "Do NOT edit files, create files, or run shell commands unless the user explicitly asks you to apply a change.",
      ].join(" ");
    default:
      return [
        "Mode: Agent.",
        "Implement in this workspace using the full conversation context — especially any Decide-mode clarifications, architecture, and agreed plan.",
        "If the user said proceed / build / start / go ahead / switch to agent, begin implementing the agreed plan immediately.",
        "Do not re-ask questions already answered in this chat unless a critical gap remains.",
        "Prefer completing the agreed scope over inventing new requirements.",
      ].join(" ");
  }
}
