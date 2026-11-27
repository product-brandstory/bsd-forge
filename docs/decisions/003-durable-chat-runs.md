# ADR 003: Durable chat runs (survive tab close)

## Status
Accepted

## Context
Chat used request-scoped SSE. Closing the browser aborted the stream and called `cancelProjectRun`, killing the Cursor agent mid-work. Users expected “send once, get a reply even if I leave.”

## Decision
1. Run agents in a **process-local background run manager** (`chat-runs.ts`), detached from the HTTP connection.
2. SSE only **subscribes** to buffered + live events. Stream `cancel` unsubscribes — it does **not** cancel the agent.
3. Explicit Stop (and sending a new prompt) still cancels via `cancelChatRun`.
4. Client reconnects with `GET /api/projects/:id/chat?stream=1` and polls until the assistant message is persisted.

## Consequences
- Tab close / refresh no longer kills in-flight work (same Node process).
- Runs are in-memory: a Docker/container restart still drops them (acceptable for v1; disk queue later if needed).
- One active run per project.
