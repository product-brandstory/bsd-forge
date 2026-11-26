# ADR 002: Hosted team studio on one server

## Status
Accepted

## Context
The local MVP wrote projects to `~/Desktop/Forge` and previewed via `127.0.0.1`, so a live URL could not work for remote teammates.

## Decision
Add a **hosted mode** (`FORGE_HOSTED=1` and/or `FORGE_ACCESS_PASSWORD`):

1. Project folders live on **server disk** (`FORGE_PROJECTS_DIR`, default `data/forge-projects`).
2. Optional **shared team password** gates `/studio` and APIs.
3. Static preview via `/api/projects/:id/site/…` (works remotely).
4. Dev-server preview via **HTTP proxy** `/api/projects/:id/preview/proxy/` (not loopback in the browser).
5. “Open” uses web URLs in hosted mode instead of macOS `open` / `file://`.

Agents still use `@cursor/sdk` **local** runtime **on that server** (one machine, one Cursor key).

## Consequences
- Internal team can open one link and work after password login.
- Not multi-tenant SaaS yet (shared password, shared agent pool / disk).
- Server must be able to run Cursor local agents for live mode; demo mode works without a key.
- Docker Compose ships as the reference deploy path.
