import type { AuthInfo, McpServer } from "@modelcontextprotocol/server";
import { authFromToolCtx, errorText } from "@/lib/mcp/tool-helpers";
import { checkMcpRateLimit, logMcpToolCall } from "@/lib/mcp/rate-limit";

type ToolAuthCtx = {
  http?: { authInfo?: AuthInfo };
  authInfo?: AuthInfo;
};

/**
 * Wrap server.registerTool so every tool gets rate limit + audit.
 */
export function withMcpToolGuards(server: McpServer): void {
  const original = server.registerTool.bind(server) as (
    name: string,
    config: unknown,
    handler: (args: unknown, ctx: unknown) => unknown,
  ) => unknown;

  server.registerTool = ((
    name: string,
    config: unknown,
    handler: (args: unknown, ctx: unknown) => unknown,
  ) => {
    const wrapped = async (args: unknown, ctx: unknown) => {
      const auth = authFromToolCtx(ctx as ToolAuthCtx);
      if (!auth) {
        return errorText("Unauthorized.");
      }

      const limited = checkMcpRateLimit(auth.keyId);
      if (limited) {
        logMcpToolCall({
          tool: name,
          keyId: auth.keyId,
          userId: auth.userId,
          ok: false,
          error: "rate_limited",
        });
        return errorText(limited);
      }

      const started = Date.now();
      try {
        const result = await handler(args, ctx);
        const isErr =
          result &&
          typeof result === "object" &&
          "isError" in result &&
          (result as { isError?: boolean }).isError === true;
        logMcpToolCall({
          tool: name,
          keyId: auth.keyId,
          userId: auth.userId,
          ok: !isErr,
          ms: Date.now() - started,
        });
        return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Tool failed.";
        logMcpToolCall({
          tool: name,
          keyId: auth.keyId,
          userId: auth.userId,
          ok: false,
          ms: Date.now() - started,
          error: message,
        });
        throw err;
      }
    };

    return original(name, config, wrapped);
  }) as typeof server.registerTool;
}
