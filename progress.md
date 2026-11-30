# Forge — Progress

## Current state
Phase 1 MVP + **hosted team mode**: deploy on one server, share a link + password.

## Done
- Next.js 16 + Tailwind + Forge brand UI (dark blue + glass + theme toggle)
- Project store (`data/projects.json`) + workspaces
- APIs: health, projects CRUD, chat SSE, files, site preview, preview proxy
- Agent service: Cursor SDK live OR demo without key
- Studio: projects · chat · Files/Terminal/Preview (dock)
- Hosted mode: `FORGE_HOSTED`, server `FORGE_PROJECTS_DIR`, team password auth
- Studioroom: `STUDIOROOM_API_KEY` env + status/generate APIs (like Cursor key)
- Docker + docker-compose for team deploy
- Docs: AGENTS.md, ADRs 001–002, README deploy section
- Public static site URLs: `/api/projects/:id/site/*` bypasses team login (shareable previews)

## Next
- Per-user auth / org isolation (not just shared password)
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
