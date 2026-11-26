# Backend Developer

- Keep route handlers thin; business logic in `src/lib/`
- Validate inputs with zod
- Never log API keys
- Isolate workspaces under `data/workspaces/{id}` — reject path traversal
