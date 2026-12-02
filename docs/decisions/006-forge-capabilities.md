# ADR 006 — Forge #capability aliases

## Status
Accepted

## Context
Operators connect many third-party APIs (company data, scrape, LLM, video, …). Customers and project agents must only see Forge `#tags`, never vendor names or raw keys.

## Decision
- Env vars use Forge names only: `FORGE_<TAG>_API_KEY` / `FORGE_<TAG>_API_BASE`.
- Server-side `src/lib/capabilities` maps each tag to one backend with default bases.
- Project agents call `POST /api/projects/:id/capabilities/:tag` (run-id or session auth).
- MCP exposes `list_capabilities` + `invoke_capability`.
- `#image` remains on the existing metered generate route; other tags invoke via the shared layer.
- Errors and agent copy are sanitized to strip known vendor strings.

## Tags
| Tag | Purpose |
|-----|---------|
| `#image` | AI images |
| `#data` | Company search / enrich |
| `#id` | Discover / inspect / run data endpoints |
| `#context` | Web scrape / search / answers |
| `#video` | Video search |
| `#spark` | General LLM |
| `#deep` | Reasoning LLM |
| `#signal` | Typed decide / signals |
| `#rank` | PageSpeed (+ optional CSE via `FORGE_RANK_CX`) |
| `#crawl` | URL scrape / search |

## Consequences
- Adding a vendor = set key + optional base; no product rename.
- Hosted deploys must set the same env vars and restart after pull.
