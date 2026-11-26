# ADR 001: Local Cursor runtime for MVP

## Status
Accepted

## Context
Forge needs one coding agent per project, with files created on disk from a web chat UI.

## Decision
Use `@cursor/sdk` **local** runtime (`local: { cwd }`) for Phase 1. Each project gets a human-named folder under `~/Desktop/Forge/<Project Name>` and a durable agent id stored in `data/projects.json`.

## Consequences
- Simple to run on one machine
- Not multi-tenant isolated yet — harden before public SaaS
- Cloud runtime can be added later without changing the chat UI contract
