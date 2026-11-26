export type ForgeChatMode =
  | "agent"
  | "plan"
  | "debug"
  | "multitask"
  | "ask";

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
    id: "plan",
    label: "Plan",
    description: "Design an approach before coding",
  },
  {
    id: "debug",
    label: "Debug",
    description: "Find and fix bugs",
  },
  {
    id: "multitask",
    label: "Multitask",
    description: "Split work across parallel tasks",
  },
  {
    id: "ask",
    label: "Ask",
    description: "Answer questions without editing",
  },
];

export function isForgeChatMode(value: unknown): value is ForgeChatMode {
  return (
    value === "agent" ||
    value === "plan" ||
    value === "debug" ||
    value === "multitask" ||
    value === "ask"
  );
}

/** SDK only accepts agent | plan — map the rest to agent + prompt hints. */
export function sdkModeFor(mode: ForgeChatMode): "agent" | "plan" {
  return mode === "plan" ? "plan" : "agent";
}

export function modePromptHint(mode: ForgeChatMode): string {
  switch (mode) {
    case "plan":
      return [
        "Mode: Plan.",
        "Produce a clear implementation plan first.",
        "Do not make large code changes until the plan is agreed, unless the user asks you to execute.",
      ].join(" ");
    case "debug":
      return [
        "Mode: Debug.",
        "Investigate root cause, reproduce carefully, then fix with minimal changes.",
        "Prefer evidence (logs, failing paths, stack traces) over guesses.",
      ].join(" ");
    case "multitask":
      return [
        "Mode: Multitask.",
        "Break the request into parallel workstreams when useful (use the task tool for subagents).",
        "Keep the main reply concise and track progress across streams.",
      ].join(" ");
    case "ask":
      return [
        "Mode: Ask.",
        "Answer questions and explain code.",
        "Do NOT edit files, create files, or run shell commands unless the user explicitly asks you to apply a change.",
      ].join(" ");
    default:
      return "Mode: Agent. Implement the request in this workspace.";
  }
}
