import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  assertCanCreateProject,
  assertCanRunAgent,
  buildCustomerSnapshot,
  getOrgById,
  getUserById,
  spendAgentCredit,
  toPublicUser,
} from "@/lib/accounts";
import {
  cancelChatRun,
  getChatRun,
  startChatRun,
} from "@/lib/chat-runs";
import {
  DEFAULT_CHAT_MODE,
  normalizeForgeChatMode,
} from "@/lib/chat-modes";
import { buildFileTree, readWorkspaceFile } from "@/lib/file-tree";
import { defaultModelId, modelCreditCost } from "@/lib/models";
import {
  countProjectsForOrg,
  createProject,
  getProject,
  listProjectsForOrg,
} from "@/lib/project-store";
import {
  hasMcpScope,
  MCP_SCOPE_READ,
  MCP_SCOPE_SPEND,
  MCP_SCOPE_WRITE,
  scopesMissingMessage,
  type McpRiskScope,
} from "@/lib/mcp/scopes";
import { withMcpToolGuards } from "@/lib/mcp/tool-guards";
import { authFromToolCtx, errorText, jsonText } from "@/lib/mcp/tool-helpers";
import type { VerifiedMcpKey } from "@/lib/mcp/keys";
import {
  CAPABILITY_TAGS,
  capabilityConfigured,
  invokeCapability,
  isCapabilityTag,
  listCapabilityStatus,
} from "@/lib/capabilities";

const MAX_FILE_CHARS = 80_000;

async function requireOrgProject(auth: VerifiedMcpKey, projectId: string) {
  const project = await getProject(projectId);
  if (!project || project.orgId !== auth.orgId) {
    return { ok: false as const, error: "Project not found." };
  }
  return { ok: true as const, project };
}

function needScope(auth: VerifiedMcpKey, scope: McpRiskScope) {
  if (!hasMcpScope(auth.scopes, scope)) {
    return scopesMissingMessage(scope);
  }
  return null;
}

export function registerForgeMcpTools(server: McpServer) {
  withMcpToolGuards(server);

  server.registerTool(
    "get_me",
    {
      title: "Get me",
      description:
        "Return the signed-in Forge user (id, email, name, role). Use when the user asks who they are.",
      inputSchema: z.object({}),
    },
    async (_args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_READ);
      if (missing) return errorText(missing);
      try {
        const user = await getUserById(auth.userId);
        if (!user) return errorText("User not found.");
        const pub = toPublicUser(user);
        return jsonText({
          id: pub.id,
          email: pub.email,
          name: pub.name,
          role: pub.role,
          org_id: auth.orgId,
        });
      } catch (err) {
        return errorText(err instanceof Error ? err.message : "Could not load user.");
      }
    },
  );

  server.registerTool(
    "get_credits",
    {
      title: "Get credits",
      description:
        "Return remaining agent and image credits, plan, and usage for this workspace.",
      inputSchema: z.object({}),
    },
    async (_args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_READ);
      if (missing) return errorText(missing);
      try {
        const snap = await buildCustomerSnapshot(auth.userId);
        if (!snap) return errorText("Account not found.");
        return jsonText({
          org_id: snap.org.id,
          org_name: snap.org.name,
          plan: snap.plan
            ? { id: snap.plan.id, name: snap.plan.name }
            : null,
          credits: snap.credits,
          usage: snap.usage,
          billing_status: snap.org.billingStatus,
          status: snap.org.status,
        });
      } catch (err) {
        return errorText(
          err instanceof Error ? err.message : "Could not load credits.",
        );
      }
    },
  );

  server.registerTool(
    "list_capabilities",
    {
      title: "List capabilities",
      description:
        "List Forge #capability tags (image, data, id, …), which are live, and supported actions. Never expose vendor names.",
      inputSchema: z.object({}),
    },
    async (_args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_READ);
      if (missing) return errorText(missing);
      const capabilities = listCapabilityStatus();
      return jsonText({
        capabilities,
        live: capabilities.filter((c) => c.configured).map((c) => c.tag),
        off: capabilities.filter((c) => !c.configured).map((c) => c.tag),
      });
    },
  );

  server.registerTool(
    "invoke_capability",
    {
      title: "Invoke capability",
      description:
        "Call a live Forge #capability (e.g. #data search, #crawl scrape). Use list_capabilities first.",
      inputSchema: z.object({
        tag: z
          .string()
          .min(1)
          .describe("Capability tag without or with #: data, crawl, video, …"),
        action: z
          .string()
          .optional()
          .describe("Action name (default is the capability's first action)"),
        input: z
          .record(z.string(), z.unknown())
          .optional()
          .describe("Action-specific fields (q, url, prompt, domain, …)"),
      }),
    },
    async (args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_READ);
      if (missing) return errorText(missing);

      const tag = args.tag.replace(/^#/, "").toLowerCase();
      if (!isCapabilityTag(tag)) {
        return errorText(
          `Unknown capability. Use one of: ${CAPABILITY_TAGS.map((t) => `#${t}`).join(", ")}`,
        );
      }
      if (!capabilityConfigured(tag)) {
        return errorText(`#${tag} is not configured on this Forge server.`);
      }
      // image generate still goes through metered project route when spending credits;
      // MCP invoke is allowed for read-style capabilities; image is generate-only.
      try {
        const result = await invokeCapability({
          tag,
          action: args.action,
          input: args.input,
        });
        return jsonText(result);
      } catch (err) {
        return errorText(
          err instanceof Error ? err.message : `#${tag} request failed`,
        );
      }
    },
  );

  server.registerTool(
    "list_projects",
    {
      title: "List projects",
      description:
        "List Forge projects in the authenticated workspace (newest first).",
      inputSchema: z.object({}),
    },
    async (_args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_READ);
      if (missing) return errorText(missing);
      try {
        const projects = await listProjectsForOrg(auth.orgId);
        return jsonText({
          projects: projects.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            created_at: p.createdAt,
            updated_at: p.updatedAt,
            message_count: p.messages.length,
          })),
        });
      } catch (err) {
        return errorText(
          err instanceof Error ? err.message : "Could not list projects.",
        );
      }
    },
  );

  server.registerTool(
    "get_project",
    {
      title: "Get project",
      description:
        "Return one project by id (metadata + recent chat messages). Must belong to this workspace.",
      inputSchema: z.object({
        project_id: z.string().min(1).describe("Project id from list_projects"),
        message_limit: z
          .number()
          .int()
          .min(0)
          .max(50)
          .optional()
          .describe("How many recent messages to include (default 10)"),
      }),
    },
    async (args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_READ);
      if (missing) return errorText(missing);
      try {
        const loaded = await requireOrgProject(auth, args.project_id);
        if (!loaded.ok) return errorText(loaded.error);
        const limit = args.message_limit ?? 10;
        const messages = loaded.project.messages.slice(-limit).map((m) => ({
          id: m.id,
          role: m.role,
          content:
            m.content.length > 4000
              ? `${m.content.slice(0, 4000)}…`
              : m.content,
          created_at: m.createdAt,
        }));
        return jsonText({
          id: loaded.project.id,
          name: loaded.project.name,
          description: loaded.project.description,
          created_at: loaded.project.createdAt,
          updated_at: loaded.project.updatedAt,
          studio_path: `/studio?project=${loaded.project.id}`,
          messages,
        });
      } catch (err) {
        return errorText(
          err instanceof Error ? err.message : "Could not load project.",
        );
      }
    },
  );

  server.registerTool(
    "create_project",
    {
      title: "Create project",
      description:
        "Create a new Forge project in this workspace. Counts against the plan project limit.",
      inputSchema: z.object({
        name: z.string().trim().min(1).max(120),
        description: z.string().trim().max(2000).optional(),
      }),
    },
    async (args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_WRITE);
      if (missing) return errorText(missing);
      try {
        const user = await getUserById(auth.userId);
        if (!user) return errorText("User not found.");
        const org = await getOrgById(auth.orgId);
        if (!org) return errorText("Workspace not found.");
        if (org.status === "suspended") {
          return errorText("Workspace suspended.");
        }

        if (user.role !== "super_admin") {
          const count = await countProjectsForOrg(auth.orgId);
          const check = await assertCanCreateProject(auth.orgId, count);
          if (!check.ok) return errorText(check.error);
        }

        const project = await createProject({
          name: args.name,
          description: args.description,
          orgId: auth.orgId,
          createdByUserId: auth.userId,
        });
        return jsonText({
          id: project.id,
          name: project.name,
          description: project.description,
          created_at: project.createdAt,
          studio_path: `/studio?project=${project.id}`,
        });
      } catch (err) {
        return errorText(
          err instanceof Error ? err.message : "Could not create project.",
        );
      }
    },
  );

  server.registerTool(
    "list_project_files",
    {
      title: "List project files",
      description:
        "List files in a project workspace (tree, skips node_modules/.git/.next).",
      inputSchema: z.object({
        project_id: z.string().min(1),
        path: z
          .string()
          .optional()
          .describe("Relative folder inside the workspace (default root)"),
      }),
    },
    async (args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_READ);
      if (missing) return errorText(missing);
      try {
        const loaded = await requireOrgProject(auth, args.project_id);
        if (!loaded.ok) return errorText(loaded.error);
        const tree = await buildFileTree(
          loaded.project.workspacePath,
          args.path?.trim() || "",
        );
        return jsonText({ project_id: loaded.project.id, tree });
      } catch (err) {
        return errorText(
          err instanceof Error ? err.message : "Could not list files.",
        );
      }
    },
  );

  server.registerTool(
    "read_project_file",
    {
      title: "Read project file",
      description:
        "Read a text file from a project workspace. Paths must stay inside the project root.",
      inputSchema: z.object({
        project_id: z.string().min(1),
        path: z
          .string()
          .min(1)
          .describe("Relative file path inside the workspace"),
      }),
    },
    async (args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_READ);
      if (missing) return errorText(missing);
      try {
        const loaded = await requireOrgProject(auth, args.project_id);
        if (!loaded.ok) return errorText(loaded.error);
        const content = await readWorkspaceFile(
          loaded.project.workspacePath,
          args.path,
        );
        const truncated = content.length > MAX_FILE_CHARS;
        return jsonText({
          project_id: loaded.project.id,
          path: args.path,
          truncated,
          content: truncated ? content.slice(0, MAX_FILE_CHARS) : content,
        });
      } catch (err) {
        return errorText(
          err instanceof Error ? err.message : "Could not read file.",
        );
      }
    },
  );

  server.registerTool(
    "send_agent_message",
    {
      title: "Send agent message",
      description:
        "Send a prompt to a project agent. Starts a durable background run and spends agent credits. Poll with get_agent_run.",
      inputSchema: z.object({
        project_id: z.string().min(1),
        message: z.string().trim().min(1).max(50_000),
        mode: z
          .enum(["agent", "ask", "decide"])
          .optional()
          .describe("Chat mode (default decide)"),
        model_id: z
          .string()
          .optional()
          .describe("Model id (default server FORGE_MODEL_ID)"),
      }),
    },
    async (args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_SPEND);
      if (missing) return errorText(missing);
      try {
        const loaded = await requireOrgProject(auth, args.project_id);
        if (!loaded.ok) return errorText(loaded.error);

        const mode = normalizeForgeChatMode(args.mode ?? DEFAULT_CHAT_MODE);
        const modelId = args.model_id?.trim() || defaultModelId();
        const cost = modelCreditCost(modelId);

        const user = await getUserById(auth.userId);
        if (!user) return errorText("User not found.");

        if (user.role !== "super_admin") {
          const can = await assertCanRunAgent(auth.orgId, cost);
          if (!can.ok) return errorText(can.error);
          const spent = await spendAgentCredit(auth.orgId, cost);
          if (!spent.ok) return errorText(spent.error);
        }

        const run = await startChatRun({
          project: loaded.project,
          prompt: args.message,
          images: [],
          savedImages: [],
          savedFiles: [],
          displayMessage: args.message,
          mode,
          modelId,
          orgId: auth.orgId,
        });

        return jsonText({
          run_id: run.runId,
          project_id: run.projectId,
          status: run.status,
          started_at: run.startedAt,
          mode,
          model_id: modelId,
          credits_spent: user.role === "super_admin" ? 0 : cost,
          hint: "Poll get_agent_run until status is done, error, or cancelled.",
        });
      } catch (err) {
        return errorText(
          err instanceof Error ? err.message : "Could not start agent.",
        );
      }
    },
  );

  server.registerTool(
    "get_agent_run",
    {
      title: "Get agent run",
      description:
        "Get status for the latest agent run on a project (and optional recent event summary).",
      inputSchema: z.object({
        project_id: z.string().min(1),
      }),
    },
    async (args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_READ);
      if (missing) return errorText(missing);
      try {
        const loaded = await requireOrgProject(auth, args.project_id);
        if (!loaded.ok) return errorText(loaded.error);
        const run = getChatRun(args.project_id);
        if (!run) {
          return jsonText({
            project_id: args.project_id,
            run: null,
            message: "No recent agent run in memory for this project.",
          });
        }
        return jsonText({ project_id: args.project_id, run });
      } catch (err) {
        return errorText(
          err instanceof Error ? err.message : "Could not load run.",
        );
      }
    },
  );

  server.registerTool(
    "cancel_agent_run",
    {
      title: "Cancel agent run",
      description: "Stop the active agent run for a project (user-initiated stop).",
      inputSchema: z.object({
        project_id: z.string().min(1),
      }),
    },
    async (args, ctx) => {
      const auth = authFromToolCtx(ctx);
      if (!auth) return errorText("Unauthorized.");
      const missing = needScope(auth, MCP_SCOPE_WRITE);
      if (missing) return errorText(missing);
      try {
        const loaded = await requireOrgProject(auth, args.project_id);
        if (!loaded.ok) return errorText(loaded.error);
        const cancelled = await cancelChatRun(args.project_id);
        return jsonText({
          project_id: args.project_id,
          cancelled,
        });
      } catch (err) {
        return errorText(
          err instanceof Error ? err.message : "Could not cancel run.",
        );
      }
    },
  );
}
