/**
 * Where users connect Forge MCP (chat / agents first).
 * Same HTTPS endpoint + Bearer `forge_live_…` - only host config shape differs.
 */

export type McpConnectHostId =
  | "claude-desktop"
  | "claude-ai"
  | "chatgpt"
  | "grok"
  | "le-chat"
  | "perplexity"
  | "slack"
  | "microsoft-copilot"
  | "raycast"
  | "n8n"
  | "zapier"
  | "other"
  | "claude-code"
  | "cursor"
  | "windsurf"
  | "vscode"
  | "cline"
  | "codex";

export type McpHostAudience = "chat" | "work" | "agent";

export type McpConnectHost = {
  id: McpConnectHostId;
  name: string;
  /** One-line why this host */
  blurb: string;
  audience: McpHostAudience;
  /** Where to paste / open settings */
  where: string;
  lang: "json" | "yaml" | "toml" | "bash" | "text";
  /** Static Bearer works today */
  works: boolean;
  /** How this host authenticates */
  authMethod: "oauth" | "bearer";
  note?: string;
  build: (endpoint: string) => string;
};

const KEY = "PASTE_YOUR_KEY_HERE";

function bearerJsonHeaders() {
  return `"Authorization": "Bearer ${KEY}"`;
}

function mcpRemoteSnippet(endpoint: string) {
  return `{
  "mcpServers": {
    "forge": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote@latest",
        "${endpoint}",
        "--header",
        "Authorization:\${AUTH_HEADER}"
      ],
      "env": {
        "AUTH_HEADER": "Bearer ${KEY}"
      }
    }
  }
}`;
}

function oauthConnectorGuide(endpoint: string, appLabel: string): string {
  return `1. Open ${appLabel} → Settings → Connectors (or Custom MCP)
2. Add a custom / remote MCP server
3. Paste this URL when asked for the server address:

${endpoint}

4. Sign in to Forge when prompted → Allow
5. In chat: "List my projects" or "List my projects"`;
}

/** Top hosts - chat first, then agent apps that can run the same tools. */
export const MCP_CONNECT_HOSTS: McpConnectHost[] = [
  {
    id: "claude-ai",
    name: "Claude.ai",
    blurb: "Claude on the web - connect via Connectors.",
    audience: "chat",
    where: "claude.ai → Settings → Connectors → Add custom connector",
    lang: "text",
    works: true,
    authMethod: "oauth",
    note: "No API key. Claude registers automatically; you sign in once.",
    build: (endpoint) => oauthConnectorGuide(endpoint, "Claude.ai"),
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    blurb: "ChatGPT custom connectors / apps.",
    audience: "chat",
    where: "ChatGPT → Settings → Connectors (Developer Mode on Plus+)",
    lang: "text",
    works: true,
    authMethod: "oauth",
    note: "Needs Plus, Pro, Business, or Enterprise. Enable Developer Mode first.",
    build: (endpoint) => oauthConnectorGuide(endpoint, "ChatGPT"),
  },
  {
    id: "grok",
    name: "Grok",
    blurb: "Grok on the web - custom MCP connectors.",
    audience: "chat",
    where: "grok.com/connectors → New Connector → Custom",
    lang: "text",
    works: true,
    authMethod: "oauth",
    note: "Custom connectors may require SuperGrok. Paste the link, then sign in to Forge.",
    build: (endpoint) => oauthConnectorGuide(endpoint, "Grok"),
  },
  {
    id: "le-chat",
    name: "Le Chat",
    blurb: "Mistral Le Chat - custom MCP connectors.",
    audience: "chat",
    where: "chat.mistral.ai → Intelligence → Connectors → Add Connector → Custom MCP",
    lang: "text",
    works: true,
    authMethod: "oauth",
    note: "Choose OAuth 2.1 when asked. Free at chat.mistral.ai.",
    build: (endpoint) => oauthConnectorGuide(endpoint, "Le Chat"),
  },
  {
    id: "claude-desktop",
    name: "Claude Desktop",
    blurb: "Chat with Claude and query Forge leads from the app.",
    audience: "chat",
    where:
      "macOS: ~/Library/Application Support/Claude/claude_desktop_config.json · Windows: %APPDATA%\\Claude\\claude_desktop_config.json",
    lang: "json",
    works: true,
    authMethod: "bearer",
    note: "Needs Node.js once. Quit Claude fully after saving.",
    build: mcpRemoteSnippet,
  },
  {
    id: "perplexity",
    name: "Perplexity",
    blurb: "Perplexity MCP / connectors.",
    audience: "chat",
    where: "Perplexity → Settings → Connectors (or MCP)",
    lang: "text",
    works: true,
    authMethod: "oauth",
    note: "If your plan shows custom MCP, paste the link and sign in.",
    build: (endpoint) => oauthConnectorGuide(endpoint, "Perplexity"),
  },
  {
    id: "other",
    name: "Other app",
    blurb: "Any chat app with remote MCP + OAuth.",
    audience: "chat",
    where: "Your app → Settings → Connectors, Integrations, or MCP",
    lang: "text",
    works: true,
    authMethod: "oauth",
    note: "Same link works anywhere that supports custom remote MCP over HTTPS.",
    build: (endpoint) => oauthConnectorGuide(endpoint, "your chat app"),
  },
  {
    id: "slack",
    name: "Slack",
    blurb: "Slackbot - query Forge from your workspace chat.",
    audience: "work",
    where: "Slackbot → Apps → add MCP server (admin may need to enable MCP)",
    lang: "text",
    works: true,
    authMethod: "oauth",
    note: "Uses Slackbot MCP client. Same Forge link + OAuth sign-in. Admin approval may be required.",
    build: (endpoint) => oauthConnectorGuide(endpoint, "Slack"),
  },
  {
    id: "microsoft-copilot",
    name: "Microsoft Copilot",
    blurb: "Copilot in Teams & Microsoft 365 - MCP plugins.",
    audience: "work",
    where: "Microsoft 365 Copilot or Teams → add MCP plugin (org admin may set up first)",
    lang: "text",
    works: true,
    authMethod: "oauth",
    note: "Common on Business / Enterprise. IT may register Forge once for your org.",
    build: (endpoint) => oauthConnectorGuide(endpoint, "Microsoft Copilot"),
  },
  {
    id: "raycast",
    name: "Raycast",
    blurb: "Raycast AI on Mac & Windows - HTTP MCP servers.",
    audience: "work",
    where: "Raycast → Settings → Extensions → MCP Servers → Add HTTP server",
    lang: "text",
    works: true,
    authMethod: "oauth",
    note: "Paste URL, pick HTTP transport, sign in when prompted.",
    build: (endpoint) => oauthConnectorGuide(endpoint, "Raycast"),
  },
  {
    id: "n8n",
    name: "n8n",
    blurb: "Automation workflows with AI + MCP tools.",
    audience: "work",
    where: "n8n → MCP Client node or AI Agent → add remote MCP server",
    lang: "text",
    works: true,
    authMethod: "oauth",
    note: "For power users automating project lookups in workflows.",
    build: (endpoint) => oauthConnectorGuide(endpoint, "n8n"),
  },
  {
    id: "zapier",
    name: "Zapier",
    blurb: "Zapier MCP / AI actions (where supported).",
    audience: "work",
    where: "Zapier → MCP or AI Action → connect custom MCP server",
    lang: "text",
    works: true,
    authMethod: "oauth",
    note: "Availability depends on your Zapier plan and MCP beta access.",
    build: (endpoint) => oauthConnectorGuide(endpoint, "Zapier"),
  },
  {
    id: "claude-code",
    name: "Claude Code",
    blurb: "Terminal Claude that can call Forge while you work.",
    audience: "agent",
    where: "Terminal (Claude Code CLI)",
    lang: "bash",
    works: true,
    authMethod: "bearer",
    build: (endpoint) =>
      `claude mcp add --transport http forge ${endpoint} \\\n  --header "Authorization: Bearer ${KEY}"`,
  },
  {
    id: "cursor",
    name: "Cursor",
    blurb: "Ask the agent in chat to list projects and credits - not about your repo code.",
    audience: "agent",
    where: "Cursor Settings → MCP, or ~/.cursor/mcp.json",
    lang: "json",
    works: true,
    authMethod: "bearer",
    note: "Same as talking to Claude: the agent calls Forge tools for project data.",
    build: (endpoint) => `{
  "mcpServers": {
    "forge": {
      "url": "${endpoint}",
      "headers": {
        ${bearerJsonHeaders()}
      }
    }
  }
}`,
  },
  {
    id: "windsurf",
    name: "Windsurf",
    blurb: "Cascade agent chat with Forge tools.",
    audience: "agent",
    where: "~/.codeium/windsurf/mcp_config.json",
    lang: "json",
    works: true,
    authMethod: "bearer",
    note: 'Uses "serverUrl" (not "url").',
    build: (endpoint) => `{
  "mcpServers": {
    "forge": {
      "serverUrl": "${endpoint}",
      "headers": {
        ${bearerJsonHeaders()}
      }
    }
  }
}`,
  },
  {
    id: "vscode",
    name: "VS Code (Copilot)",
    blurb: "Copilot Chat can call Forge for project context.",
    audience: "agent",
    where: ".vscode/mcp.json or Command Palette → MCP: Add Server",
    lang: "json",
    works: true,
    authMethod: "bearer",
    build: (endpoint) => `{
  "servers": {
    "forge": {
      "type": "http",
      "url": "${endpoint}",
      "headers": {
        ${bearerJsonHeaders()}
      }
    }
  }
}`,
  },
  {
    id: "cline",
    name: "Cline",
    blurb: "Agent chat inside VS Code / compatible editors.",
    audience: "agent",
    where: "Cline → MCP settings (cline_mcp_settings.json)",
    lang: "json",
    works: true,
    authMethod: "bearer",
    build: (endpoint) => `{
  "mcpServers": {
    "forge": {
      "url": "${endpoint}",
      "headers": {
        ${bearerJsonHeaders()}
      },
      "disabled": false
    }
  }
}`,
  },
  {
    id: "codex",
    name: "OpenAI Codex",
    blurb: "Codex CLI agent with Forge tools.",
    audience: "agent",
    where: "Terminal (codex CLI)",
    lang: "bash",
    works: true,
    authMethod: "bearer",
    note: "ChatGPT web uses OAuth above - CLI path works with Bearer.",
    build: (endpoint) =>
      `codex mcp add forge --url ${endpoint} \\\n  --header "Authorization: Bearer ${KEY}"`,
  },
];

export function getMcpConnectHost(id: McpConnectHostId): McpConnectHost {
  const host = MCP_CONNECT_HOSTS.find((h) => h.id === id);
  if (!host) return MCP_CONNECT_HOSTS[0]!;
  return host;
}

/** Browser chat apps - OAuth, no API key (Claude.ai, ChatGPT, Perplexity, …). */
export function getWebChatHosts(): McpConnectHost[] {
  return MCP_CONNECT_HOSTS.filter((h) => h.audience === "chat" && h.authMethod === "oauth");
}

/** Work & productivity apps - Slack, Copilot, Raycast, n8n, … */
export function getWorkAppHosts(): McpConnectHost[] {
  return MCP_CONNECT_HOSTS.filter((h) => h.audience === "work" && h.authMethod === "oauth");
}

/** Desktop / CLI - needs API key + config snippet. */
export function getDesktopConnectHosts(): McpConnectHost[] {
  return MCP_CONNECT_HOSTS.filter((h) => h.authMethod === "bearer");
}

export function mcpHostsByAudience(audience: McpHostAudience): McpConnectHost[] {
  return MCP_CONNECT_HOSTS.filter((h) => h.audience === audience);
}
