# Forge — Agent Guide

Product: web studio where each project has a dedicated Cursor agent and disk workspace.

## Conventions
- Keep changes small and vertical (API + UI for one path).
- Business logic in `src/lib/`. Route handlers stay thin.
- Project folders: local `~/Desktop/Forge/<Project Name>`; hosted `FORGE_PROJECTS_DIR` (default `data/forge-projects`).
- Metadata index stays in `data/projects.json` (or `FORGE_DATA_DIR`). Never escape a project workspace root.
- Demo mode when `CURSOR_API_KEY` is missing; live mode uses `@cursor/sdk` local runtime **on the host**.
- Team deploy: `FORGE_HOSTED=1` + `FORGE_ACCESS_PASSWORD` + Docker Compose (see README).
- Project agents must run all shell/terminal work themselves — never ask the human to run npm/docker/commands.
- Prefer clarity in UI copy. Brand is **Forge**.

## Capabilities
- Public tags only: `#image` `#data` `#id` `#context` `#video` `#spark` `#deep` `#signal` `#rank` `#crawl`.
- Keys: `FORGE_<TAG>_API_KEY` (+ optional `_API_BASE`). Never name vendors in UI/agent copy.
- Status: `GET /api/capabilities/status`. Invoke: `POST /api/projects/:id/capabilities/:tag`.
- ADR: `docs/decisions/006-forge-capabilities.md`.

## MCP
- Remote MCP: `/api/mcp` (Bearer `forge_live_` keys). Manage at `/settings/mcp`.
- Connect guide: `docs/mcp-connect.md`. Keys in `data/mcp-keys.json`.
- Capability tools: `list_capabilities`, `invoke_capability`.

## Docs
- Roles: `docs/agents/`
- ADRs: `docs/decisions/`
- Status: `progress.md`

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

