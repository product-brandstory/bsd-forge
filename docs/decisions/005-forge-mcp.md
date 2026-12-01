# ADR 005: Forge remote MCP (API keys first)

## Status
Accepted

## Context
Customers and operators want to drive Forge from Cursor Desktop, Claude Code, and other MCP clients — list projects, read files, and send agent messages without the browser UI. SDR Room already ships a hardened MCP stack (`mcp-handler` + Bearer keys + risk scopes + OAuth).

## Decision
1. Copy the **SDR Room pattern**: `mcp-handler` + `@modelcontextprotocol/server`, endpoint `POST/GET/DELETE /api/mcp`, risk scopes `mcp:read|write|spend`, rate limits, and audit logs.
2. **Auth = Bearer API keys** (`forge_live_…` in `data/mcp-keys.json`) **and OAuth** (DCR + CIMD-friendly metadata, PKCE, consent) for ChatGPT/Claude connectors. Tokens in `data/mcp-oauth.json`.
3. Keys/tokens are **user + org bound**. Tools enforce `project.orgId === key.orgId`.
4. Middleware leaves `/api/mcp`, `/oauth/*`, and `/.well-known/*` public; credentials are on the Authorization header.
5. Spending tools call the same `assertCanRunAgent` / `spendAgentCredit` path as the studio chat API.
6. In-app management at `/settings/mcp` (keys + ChatGPT connect steps).

## Consequences
- Desktop/agent clients and ChatGPT plugins can automate Forge.
- JSON stores match accounts/projects for early SaaS; migrate with accounts later.
- ChatGPT requires a public HTTPS origin (`FORGE_PUBLIC_ORIGIN`).
