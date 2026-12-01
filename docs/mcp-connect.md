# Forge MCP — Connect guide

Remote MCP for Forge workspaces. **OAuth** for ChatGPT / Claude.ai connectors; **Bearer API keys** for Desktop / agents.

**Server:** `forge` · **version:** `1.0.0`

## Endpoint

```
https://<your-host>/api/mcp
```

Local: `http://127.0.0.1:3000/api/mcp` (Desktop keys only — ChatGPT needs HTTPS)

In-app UI: **Account menu → MCP keys** or `/settings/mcp`

Set **`FORGE_PUBLIC_ORIGIN`** (or `MCP_PUBLIC_URL`) to the canonical HTTPS origin in production.

## Connect ChatGPT (OAuth)

ChatGPT cannot reach `localhost`. Use your public HTTPS host (e.g. `https://forge.brandstory.ai/api/mcp`).

1. ChatGPT → **Plugins** → **Add custom MCP server**
2. Name: `Forge`
3. Server URL: `https://<your-host>/api/mcp`
4. Authentication: **OAuth**
5. Create → ChatGPT opens Forge login → sign in → **Allow**

### OAuth endpoints

| Endpoint                                  | Purpose                     |
| ----------------------------------------- | --------------------------- |
| `/.well-known/oauth-authorization-server` | RFC 8414 metadata           |
| `/.well-known/oauth-protected-resource`   | MCP resource metadata       |
| `/oauth/authorize`                        | Authorization (PKCE)        |
| `/oauth/token`                            | Token exchange              |
| `/oauth/register`                         | Dynamic client registration |

OAuth clients / codes / tokens: `data/mcp-oauth.json`.

## Connect Desktop / agents (Bearer key)

1. Sign in → `/settings/mcp` → **Create key** → copy `forge_live_…` once
2. Keys expire in **90 days** by default (revoke anytime)
3. Only the SHA-256 hash is stored (`data/mcp-keys.json`)

### Scopes

| Scope       | Tools |
| ----------- | ----- |
| `mcp:read`  | get_me, get_credits, list/get project, files, get_agent_run |
| `mcp:write` | create_project, cancel_agent_run |
| `mcp:spend` | send_agent_message (spends agent credits) |

Legacy scope `mcp` = all three. Read is always included when any other scope is granted.

### Claude Desktop (`mcp-remote`)

```json
{
  "mcpServers": {
    "forge": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote@latest",
        "https://<your-host>/api/mcp",
        "--header",
        "Authorization:${AUTH_HEADER}"
      ],
      "env": {
        "AUTH_HEADER": "Bearer forge_live_YOUR_SECRET"
      }
    }
  }
}
```

### Claude Code

```bash
claude mcp add --transport http forge https://<your-host>/api/mcp \
  --header "Authorization: Bearer forge_live_YOUR_SECRET"
```

### Cursor

Add a custom MCP server pointing at the same URL with the Authorization header, or use `mcp-remote` as above.

## Tools

| Tool                 | Scope | Purpose                                      |
| -------------------- | ----- | -------------------------------------------- |
| `get_me`             | read  | Current user                                 |
| `get_credits`        | read  | Plan + remaining agent/image credits         |
| `list_projects`      | read  | Org-scoped projects                          |
| `get_project`        | read  | Project metadata + recent messages           |
| `create_project`     | write | New project (plan limits apply)              |
| `list_project_files` | read  | Workspace tree                               |
| `read_project_file`  | read  | Read a text file (workspace-rooted)          |
| `send_agent_message` | spend | Start durable agent run (charges credits)    |
| `get_agent_run`      | read  | Poll latest run status                       |
| `cancel_agent_run`   | write | Stop active run                              |

## Security notes

- `/api/mcp` is public in middleware; auth is **Bearer only** (no session cookie).
- Keys are org-bound. Tools never cross into another customer's projects.
- Rate limit: `MCP_RATE_LIMIT_PER_MIN` (default 60) per key per process.
- Max active keys per user: `MCP_MAX_KEYS_PER_USER` (default 10).

## Not yet

- Service-account keys managed by org admins separately
- Cross-org access for super admins via MCP (studio stays org-scoped)
