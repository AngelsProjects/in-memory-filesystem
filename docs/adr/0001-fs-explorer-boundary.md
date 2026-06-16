# 0001 — File Explorer Boundary: a Stateless Browser

**Status:** Accepted
**Date:** 2026-06-16

## Context

Part 2 puts a web UI over the Part-1 in-memory `FileSystem`. We had to decide
where filesystem state and path resolution live.

## Decision

The browser holds **no filesystem state**. All structure, navigation resolution,
and mutation happen server-side:

- A single server-side `FileSystem` singleton (`web/lib/server/fs-singleton.ts`)
  owns the one tree, shared across all requests.
- Route Handlers under `/api/fs` accept a **path** (absolute or relative with
  `.`/`..`) per request and resolve it against `root` using the Part-1
  `PathResolver` — reused, not duplicated (`web/lib/server/path-ops.ts`).
- We do **not** use the Part-1 `Session` (which carries a cwd) server-side, and
  we keep **no** per-client session. "Current directory" is purely a client
  display concern, stored in the `?path=` URL search param.

## Consequences

- **Decoupling:** the browser is a thin view; the API is the contract. The core
  FS never reaches the client. Swapping the UI or adding clients changes nothing
  server-side.
- **Statelessness:** any request is self-describing (its path), so handlers are
  trivially testable and there is no session lifecycle to manage.
- **Singleton/persistence tradeoff:** state lives in process memory. It resets on
  server restart and is **not** shared across multiple server instances or
  serverless cold starts. This is acceptable for a single-process demo. The swap
  path for production is to back the singleton with a durable store (Redis/DB)
  behind the same `FileSystem` facade — call sites are unchanged.
- **Path safety:** `PathResolver.isValidName` rejects `/`, `.`, `..` in leaf
  names; `mv` destinations are additionally validated by a boundary zod regex
  (defense in depth — boundary + core).
- **One error mapper:** `web/lib/server/error-response.ts` maps every
  `FileSystemError` code to an HTTP status (404/409/400) in exactly one place;
  the client surfaces `code`, never message text.

## Build note (importing the core unmodified)

The Part-1 core uses NodeNext-style `./x.js` import specifiers that resolve to
`./x.ts` source. To import it from the Next app **without modifying core**, the
web build uses webpack with `experimental.extensionAlias` (`.js` → `.ts`) rather
than Turbopack, which does not perform that extension remapping. This is a build
tooling choice only; it has no effect on the runtime architecture above.
