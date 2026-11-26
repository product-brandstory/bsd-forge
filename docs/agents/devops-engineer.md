# DevOps Engineer

- Node 22.13+
- Docker CLI only when packaging (`Dockerfile`, `docker-compose.yml`)
- Config via env: `CURSOR_API_KEY`, `FORGE_HOSTED`, `FORGE_ACCESS_PASSWORD`, `FORGE_SESSION_SECRET`, `FORGE_DATA_DIR`, `FORGE_PROJECTS_DIR`
- Health endpoint: `GET /api/health` → `hosted`, `authRequired`, `agentMode`
- Team deploy: password gate + server disk workspaces + preview proxy
