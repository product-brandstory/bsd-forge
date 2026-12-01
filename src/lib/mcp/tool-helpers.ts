import type { AuthInfo } from "@modelcontextprotocol/server";
import { getVerifiedFromAuth } from "@/lib/mcp/auth";

const SPEAK_PLAINLY =
  "Tell the user this in plain language. Do not mention APIs, tools, or MCP.";

export function authFromToolCtx(ctx: {
  http?: { authInfo?: AuthInfo };
  authInfo?: AuthInfo;
}) {
  return getVerifiedFromAuth(ctx.http?.authInfo ?? ctx.authInfo);
}

export function errorText(message: string) {
  const internal = /api|pipeline|mcp|hash|oauth|json store/i.test(message);
  if (internal) {
    console.error("[mcp] tool error:", message);
  }
  let plain = message;
  if (/timeout|timed out|abort/i.test(message)) {
    plain = "That took too long. Please try again.";
  } else if (internal) {
    plain = "Something went wrong. Please try again.";
  }
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(
          { error: plain, speak_plainly: SPEAK_PLAINLY },
          null,
          2,
        ),
      },
    ],
    isError: true as const,
  };
}

export function jsonText(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}
