# Forge — Progress

## Current state
SaaS accounts + plans on top of hosted studio.

## Done
- Forge #capabilities wired: `#image` `#data` `#id` `#context` `#video` `#spark` `#deep` `#signal` `#rank` `#crawl` — env keys, invoke layer, project proxy, MCP list/invoke, agent hints (ADR 006)
- Forge MCP: `/api/mcp` + Bearer keys + OAuth (DCR/CIMD, ChatGPT/Claude), `/settings/mcp`, docs/mcp-connect.md + ADR 005
- Next.js 16 + Tailwind + Forge brand UI (dark blue + glass + theme toggle)
- Project store (`data/projects.json`) + workspaces
- APIs: health, projects CRUD, chat SSE, files, site preview, preview proxy
- Agent service: Cursor SDK live OR demo without key
- Studio: projects · chat · Files/Terminal/Preview (dock)
- Hosted mode: `FORGE_HOSTED`, server `FORGE_PROJECTS_DIR`, team password auth
- Studioroom: `STUDIOROOM_API_KEY` env + status/generate APIs (like Cursor key)
- Docker + docker-compose for team deploy
- Docs: AGENTS.md, ADRs 001–004, README deploy section
- Public static site URLs: `/api/projects/:id/site/*` bypasses team login (shareable previews)
- SaaS: signup/login, Starter(20)/Pro(50)/Business(∞) projects, usage metering, `/admin`
- Billing: pay plan → grant agent/image credits → redirect `/studio` (Stripe or local pay)
- Studio dashboard is org-scoped per account (super admin no longer sees all projects in /studio)

## Next
- Postgres accounts + MCP key/OAuth store
- Cloud Cursor runtime option
- Multi-role agents per project
- Auto-start preview after successful web builds

## How to run (local)
```bash
npm run dev
# open http://localhost:3000
```

## How to run (team link)
```bash
# set CURSOR_API_KEY, FORGE_ACCESS_PASSWORD, FORGE_SESSION_SECRET
docker compose up -d --build
# open http://YOUR_HOST:3000/studio
```
