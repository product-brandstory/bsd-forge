# Forge

Web studio that works like Cursor chat: each project gets its own agent and a private workspace on disk.

## What you get

1. **Landing** — brand-first intro  
2. **Studio** — projects · chat · files · terminal · preview  
3. **Per-project agent** — Cursor SDK local runtime (or demo mode without a key)  
4. **SaaS mode** — customer signup/login, 3 plans, usage limits, super-admin console  
5. **Hosted deploy** — Docker on one server with disk-backed project workspaces  

## Quick start (local)

```bash
npm install
cp .env.example .env.local
# optional: paste CURSOR_API_KEY for live agents
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) → **Get started** (signup) or **Sign in**.

Plans: **Starter** (20 projects) · **Pro** (50) · **Business** (unlimited). Super admin console: `/admin`.

### Demo vs live

| Mode | When | Behavior |
|------|------|----------|
| **Demo** | No `CURSOR_API_KEY` | Simulated agent writes starter files |
| **Live** | Key set | Real `@cursor/sdk` agent on the project folder |

### Studioroom API key

Same pattern as Cursor — add to `.env.local`:

```env
STUDIOROOM_API_KEY=your_studioroom_key
# optional:
# STUDIOROOM_API_BASE=https://app.studioroom.ai
# STUDIOROOM_GENERATE_PATH=/api/v1/images/generate
```

Then restart `npm run dev`. Health shows `studioroomMode: "live"` and the studio header shows **STUDIO ROOM**.

Agents can generate into a project via:

`POST /api/projects/:id/studioroom/generate` `{ "prompt": "hero image …" }`  
→ saves under `studioroom/images/` in that project.

## Deploy for your team (live link)

Goal: you run Forge on **one server**; customers create accounts, pick a plan, and work in isolated workspaces. You use `/admin` to see every onboarded customer and their usage.

### 1. Configure env

```bash
cp .env.example .env.local
```

Set at least:

```env
CURSOR_API_KEY=your_key
FORGE_HOSTED=1
FORGE_ACCESS_PASSWORD=a-strong-team-password
FORGE_SESSION_SECRET=a-long-random-string
FORGE_PROJECTS_DIR=/data/forge-projects   # or any server path
FORGE_DATA_DIR=/data
```

### 2. Docker (recommended)

```bash
# export CURSOR_API_KEY / FORGE_ACCESS_PASSWORD / FORGE_SESSION_SECRET
docker compose up -d --build
```

Open `http://YOUR_SERVER:3000/studio` → login → work.

### 3. Bare Node on a VPS

```bash
npm ci
npm run build
FORGE_HOSTED=1 \
FORGE_ACCESS_PASSWORD=... \
FORGE_SESSION_SECRET=... \
CURSOR_API_KEY=... \
FORGE_PROJECTS_DIR=/var/forge/projects \
FORGE_DATA_DIR=/var/forge/data \
npm run start
```

Put Nginx/Caddy in front with HTTPS if the box is on the public internet.

**Nginx must allow large multipart uploads + SSE** or Studio shows HTTP 413 on big zips/images:

```nginx
client_max_body_size 512m;
proxy_buffering off;
proxy_read_timeout 3600s;
```

Chat text is small JSON now; files upload separately as multipart to `/api/projects/:id/attachments`.  
Full example: [`deploy/nginx-forge.conf`](deploy/nginx-forge.conf). After editing: `sudo nginx -t && sudo systemctl reload nginx`.

### What teammates get

| Feature | Hosted behavior |
|---------|-----------------|
| Chat + agent | Runs on the **server** (your Cursor key) |
| Project files | Stored under `FORGE_PROJECTS_DIR` on the server |
| Preview | Web preview + optional proxied dev server |
| Open / Copy | Web links (not `file://` on their laptop) |
| MCP | `/api/mcp` with Bearer `forge_live_` keys — see [docs/mcp-connect.md](docs/mcp-connect.md) |

### Important limits

- Shared password is **team access**, not per-user accounts yet.
- Everyone shares the same server disk and agent capacity.
- Live agents require a host that can run `@cursor/sdk` local runtime.
- Don’t expose without `FORGE_ACCESS_PASSWORD` (or put it behind VPN/SSO).

## Architecture

```
Browser (team link)
  → password gate (optional)
  → POST /api/projects/:id/chat (SSE)
    → agent-service on the server
      → files in FORGE_PROJECTS_DIR/<name>
  → Preview: /api/projects/:id/site/… or preview/proxy/
```

- Project index: `data/projects.json` (or `FORGE_DATA_DIR`)
- Local folders default: `~/Desktop/Forge/<name>/`
- Hosted folders default: `data/forge-projects/<name>/`

## Skills

### MotionSites (visual craft — opt-in)
[Motionsites-AI/claude-skill](https://github.com/Motionsites-AI/claude-skill) lives under `skills/motionsites-web-builder/`. Forge loads it **only** when the chat explicitly asks for MotionSites (e.g. “use motionsites”, “with MotionSites”). Plain website / replicate requests do not load it.

### India landing guardrails (content reference)
`skills/india-landing-guardrails/` holds India-first CRO / page-type / SEO-AEO-GEO / FAQ guidance for bulk landings. Agents **refer** to it; they do not rigidly enforce every rule.

```bash
# optional override
FORGE_SKILLS_DIR=/app/skills
```

## Scripts

- `npm run dev` — development  
- `npm run build` / `npm run start` — production  
- `GET /api/health` — ok, agentMode, hosted, authRequired  

## Docs

- `AGENTS.md` — conventions  
- `docs/decisions/` — ADRs  
- `docs/agents/` — role guides  
- `progress.md` — status  

## Phase roadmap

1. **Now** — local MVP + hosted team mode (password + server disk + remote preview)  
2. Per-user auth / org isolation  
3. Cloud Cursor runtime option  
4. Multi-role agents per project  
