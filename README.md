# In-Memory Filesystem + In-Browser File Explorer

A two-part TypeScript project: a strict in-memory filesystem core and a Next.js
App Router web explorer over it.

---

## 1. Getting Started

### Prerequisites

- **Node.js 24+** (tested on v25.9.0; anything ≥ 24 works)
- **pnpm** — `npm install -g pnpm`

### Install

```bash
pnpm install
```

### Run core tests (Part 1)

```bash
pnpm --filter @fs/core test
# or from the repo root (both point at the same suite)
pnpm test
```

184 tests, Vitest 4, `environment: 'node'`.

### Run web tests (Part 2)

```bash
pnpm --filter web test
```

51 tests covering route handlers, zod schemas, error mapper, path ops, typed API
client, and the FS singleton.

### Run E2E tests

```bash
pnpm --filter web exec playwright test
```

9 Playwright tests (Chromium). Requires the dev server to be running on port 3001,
or `reuseExistingServer: false` will start one automatically.

### Run dev server

```bash
pnpm --filter web dev
```

Open <http://localhost:3000>. The app seeds a demo tree so every feature is
immediately exercisable:

```text
/school/homework/math.txt
/school/notes.txt
/docs/math.txt           ← duplicate name: find("math.txt") returns 2 results
```

### Run typecheck (all packages)

```bash
pnpm -r typecheck
```

---

## 2. Architecture Overview

### Monorepo layout

```text
.
├── src/fs/                   # Part 1 — core (package: @fs/core)
│   ├── nodes.ts              # FileSystemNode, FileNode, DirectoryNode
│   ├── errors.ts             # FileSystemError hierarchy (7 classes)
│   ├── clock.ts              # Clock interface + SystemClock (injectable time)
│   ├── file-system.ts        # Stateless FileSystem facade
│   ├── session.ts            # Session: cwd navigation + shell API
│   └── path.ts               # PathResolver: parse, resolve, validate
├── tests/                    # Core unit tests (Vitest, environment: node)
├── web/                      # Part 2 — Next.js App Router
│   ├── app/
│   │   ├── page.tsx          # RSC shell (Suspense wrapper)
│   │   ├── components/       # Explorer, Breadcrumb, Toolbar, Listing, FileModal
│   │   └── api/fs/           # Route Handlers: ls, read, find, mkdir, touch, write, mv, rmdir, rm
│   ├── lib/
│   │   ├── api-client.ts     # Typed fetch client + FsApiError
│   │   ├── types.ts          # Entry, response/error envelope types
│   │   ├── path-display.ts   # breadcrumbs, joinPath, parentOf
│   │   └── server/           # fs-singleton, path-ops, error-response, validation
│   ├── tests/                # Web unit tests
│   └── e2e/                  # Playwright E2E suite
├── docs/
│   ├── PLAN.md               # Design doc: acceptance criteria, complexity, SOLID, edge cases
│   ├── adr/                  # Architecture Decision Records
│   └── transcript/           # Per-session AI interaction logs
├── CLAUDE.md                 # Binding repo conventions
└── Assignment.md             # Original problem statement
```

### Core: FileSystem / Session split

`FileSystem` is **stateless** — every method takes an explicit `DirectoryNode` as
its target and holds no current-working-directory. `Session` is a thin wrapper that
owns a single `cwd` reference and exposes the shell API (`cd`/`pwd`/`ls`/`mkdir`/
`rmdir`/`touch`/`write`/`read`/`mv`/`find`), delegating all tree work to an injected
`FileSystem`.

Why the split: one shared `FileSystem` instance can back many independent `Session`s,
each with its own `cwd`. This is the seam the In-Browser File Explorer builds on
(the web layer uses `FileSystem` directly with explicit paths — no `Session` needed).
It also enforces the SRP: tree invariants live in `FileSystem`, navigation state in
`Session`, HTTP translation in route handlers.

### Web: stateless path-based API

The browser holds **no** filesystem state. Every Route Handler request carries a
path (absolute or relative with `.`/`..`), resolved server-side against the shared
`FileSystem` singleton via `PathResolver`. "Current directory" is a client-only
display concern stored in the `?path=` URL search param.

See [`docs/adr/0001-fs-explorer-boundary.md`](docs/adr/0001-fs-explorer-boundary.md)
for the full decision record.

**Endpoints** (all under `/api/fs`, zod-validated):

| Method | Route | Purpose |
| ------ | ----- | ------- |
| GET | `ls?path=` | list a directory (entries with `kind`) |
| GET | `read?path=` | read a file |
| GET | `find?path=&name=` | exact-name search in subtree |
| POST | `mkdir` `{path}` | create a directory |
| POST | `touch` `{path}` | create a file |
| POST | `write` `{path, content}` | replace file content |
| POST | `mv` `{path, destination}` | rename a file in place |
| DELETE | `rmdir?path=` | remove a directory |
| DELETE | `rm?path=` | remove a file |

**Error mapper** — `web/lib/server/error-response.ts` is the single place
`FileSystemError` codes map to HTTP statuses (404/409/400). The typed client
(`web/lib/api-client.ts`) throws `FsApiError` carrying `code` + `status`; the UI
branches on `code`, never on message text.

**React 19 client** — `useTransition` for navigation + mutations, `useOptimistic`
for create/delete in the listing. Breadcrumb, file viewer/editor modal, find box.
Keyboard-navigable and accessible.

### Big-O complexity

`d` = depth of cwd, `k` = children in a directory, `n` = nodes in subtree,
`m` = content length in bytes.

| Op | Time | Space | Notes |
| -- | ---- | ----- | ----- |
| cd | O(1) | O(1) | Map lookup of child, or follow `parent`. |
| pwd | O(d) | O(d) | Walk parent pointers to root, join names. |
| mkdir | O(1) | O(1) | Collision check + Map insert. |
| ls | O(k) | O(k) | Materialize child names. |
| rmdir | O(1) | O(1) | Map lookup + delete (plus child-type checks). |
| touch | O(1) | O(1) | Collision check + Map insert. |
| write | O(1)* | O(m) | Replace content reference; *string of length m costs O(m) to store. |
| read | O(1) | O(1) | Return content reference (string is immutable). |
| mv | O(1)+O(m) | O(m) | Collision check + delete + re-insert; O(m) for content copy. |
| find | O(n) | O(n) | Iterative DFS over subtree; must visit every node to match by name. |

Performance smoke: `find` over a 1,000-node tree (50 dirs × 20 files) consistently
completes in under 5 ms.

### Error hierarchy

```text
FileSystemError (base)
├── NotFoundError          code: "NOT_FOUND"         → HTTP 404
├── NotADirectoryError     code: "NOT_A_DIRECTORY"   → HTTP 400
├── IsADirectoryError      code: "IS_A_DIRECTORY"    → HTTP 400
├── NameCollisionError     code: "NAME_COLLISION"    → HTTP 409
├── InvalidPathError       code: "INVALID_PATH"      → HTTP 400
├── NotAChildError         code: "NOT_A_CHILD"       → HTTP 400
└── RemoveRootError        code: "REMOVE_ROOT"       → HTTP 400
```

All subclasses set a stable machine-readable `code`. Callers branch on the class or
`code`, never on message text. The web layer maps all codes to HTTP statuses in one
place (`error-response.ts`).

---

## 3. Key Design Tradeoffs

### Map vs plain object for children

`DirectoryNode.children` is `Map<string, FileSystemNode>`, not `Record<string,
FileSystemNode>`. Beyond O(1) average lookup/insert/delete (vs O(k) linear scan on
an array), `Map` eliminates prototype-pollution attacks: keys like `__proto__` and
`constructor` are inert in a `Map` but would corrupt `Object.prototype` in a plain
object.

### Custom error class hierarchy vs Result/Either

A typed `throw`/`catch` hierarchy was chosen over a `Result<T, E>` monad. In
Node.js/Next.js, exceptions propagate naturally through async boundaries and are
caught by a single error-mapper at the route-handler layer — no `.mapErr` threading
required through every call site. The stable `code` string on each subclass gives
the same machine-readable discriminant a Result type would provide.

### FileSystem/Session split vs single stateful class

A single stateful class (holding both the tree and cwd) is the "obvious" design but
violates SRP and makes multi-session use impossible without per-instance tree
duplication. The split means one `FileSystem` instance can back any number of
independent `Session`s — directly exploited by the web explorer (which uses
`FileSystem` with explicit paths, no `Session`).

### Recursive find → iterative explicit-stack DFS

The initial implementation used a recursive `dfs` helper. A pathologically deep tree
(e.g. 10,000 nested single-child directories) would overflow the JS call stack.
Converted to an explicit `DirectoryNode[]` stack: same O(n) time, same output order,
no stack overflow risk. The conversion also removed the only `Array.pop()!` non-null
assertion that had crept into the first draft.

### Singleton in-memory store vs durable persistence

State lives in process memory and resets on server restart. This is acceptable for a
single-process demo. The swap path for production: back the singleton with a durable
store (Redis/DB) behind the same `FileSystem` facade — call sites are unchanged
because the facade is the stable contract.

### Stateless path-based API vs per-client session map

The assignment wording ("calls backend APIs") and the statelessness principle led to
a design where each request is self-describing (carries its path). No session
lifecycle, no session ID in cookies, no server-side map of client states. "Current
directory" is the `?path=` URL param — the browser's address bar is the session
store. This makes handlers trivially testable and restartable.

### `next build --webpack` vs Turbopack

The Part-1 core uses NodeNext-style `./x.js` import specifiers that resolve to
`./x.ts` source. Turbopack (the Next 16 default) does not remap `.js` → `.ts`, so
the build failed. Webpack with `experimental.extensionAlias` performs the remapping,
letting `web/` import the core **unmodified**. This is a build-tooling detail; the
runtime architecture is unaffected. Pinned in `web/vercel.json`; the swap path back
to Turbopack is to add `resolveExtensions` when Turbopack ships first-class support
for extension aliasing.

### `read` returns string reference vs defensive copy

`FileNode` stores content as a `string`. Strings in JavaScript are immutable
primitives — a caller holding a returned reference cannot mutate the stored content
through it. A defensive copy would be O(m) allocation with no correctness benefit.
If content were a mutable object (e.g. a `Buffer`), defensive copying or returning a
read-only view would be necessary.

---

## 4. Future Extensions

### Extension 1: Symlinks and Hardlinks

**Why:** The `FileSystemNode` abstract class is the Open/Closed seam: new node kinds
are additions, not modifications. `SymlinkNode` and `HardlinkNode` can be added
without touching any existing node class, error class, or method signature — exactly
what OCP promises.

**Code changes:**

- `src/fs/nodes.ts` — add `SymlinkNode extends FileSystemNode` with `targetPath:
  string`, and `HardlinkNode` that holds a shared `ContentRef` object (both the
  original `FileNode` and any hardlinks point at the same `ContentRef` — moving or
  renaming the original does not break hardlinks).
- `src/fs/path.ts` — extend `PathResolver.resolve()` to follow symlinks, passing a
  `visited: Set<FileSystemNode>` to detect and throw `SymlinkCycleError` on cycles.
- `src/fs/file-system.ts` — `readFile()` and `list()` dereference symlinks
  transparently; a `followLinks` flag controls whether `ls` shows the link or its
  target.
- `src/fs/errors.ts` — add `SymlinkCycleError extends FileSystemError` with code
  `"SYMLINK_CYCLE"`.
- Tests — cycle detection, hardlink write-through (write to original, read via link),
  symlink across directory boundaries.

### Extension 2: Permissions and Multiple Users

**Why:** Directly relevant to Material Security's domain (access control on files).
Also demonstrates the Dependency Inversion seam on `FileSystem`: inject a
`PermissionChecker` rather than hardcoding access logic inside the tree operations.

**Code changes:**

- `src/fs/permissions.ts` — `User`, `Group`, and `PermissionBits` models; a
  `PermissionChecker` interface with `assertCanRead(node, user)` and
  `assertCanWrite(node, user)`.
- `src/fs/nodes.ts` — `FileSystemNode` gains `owner: string`, `group: string`, and
  `mode: number` (Unix permission bits).
- `src/fs/file-system.ts` — constructor accepts an optional `PermissionChecker`;
  every mutating operation calls `permissionChecker.assertCanWrite(node, currentUser)`
  before acting.
- `src/fs/errors.ts` — add `PermissionDeniedError extends FileSystemError` with code
  `"PERMISSION_DENIED"` → HTTP 403.
- `src/fs/session.ts` — `Session` gains `switchUser(userId: string)` (no auth
  required per spec; used for testing permission scenarios).
- Tests — read-only file blocks write, group permission grants access, root user
  bypasses all checks.

### Extension 3: Streaming File Contents

**Why:** Production filesystems handle files larger than RAM. This extension shows
awareness of scale: large files, concurrent readers/writers, and random access —
without breaking the existing synchronous API.

**Code changes:**

- `src/fs/file-handle.ts` — introduce `FileHandle` returned by `FileSystem.open(path,
  mode)`. The handle holds a direct reference to the `FileNode` (not the path), so
  rename/move while a handle is open is safe — the handle tracks the node, not the
  name.
- `src/fs/nodes.ts` — `FileNode` gains an internal `ReadableStream` / `WritableStream`
  interface (Node 24 native streams) alongside the existing synchronous `content`
  field.
- `src/fs/rw-lock.ts` — a simple `RWLock`: one writer blocks all readers; multiple
  concurrent readers share. Implemented as a promise queue — no native threads needed.
- `FileHandle` API:
  - `read(offset?, length?)` → `AsyncIterable<Uint8Array>` for streaming reads
  - `write(stream: ReadableStream<Uint8Array>)` → `Promise<void>` for streaming writes
  - `seek(offset: number)` for random access
  - `close()` releases the lock
- The existing synchronous `readFile`/`writeFile` API is unchanged — the streaming
  path is purely additive via `open()`.
- Tests — concurrent readers get consistent snapshots; writer waits for readers;
  handle survives a `mv` of the underlying file.

---

## 5. How I Used AI

I used **Claude Code** across 5 sessions following a deliberate multi-prompt chain:
lock design → scaffold RED tests → implement GREEN → build explorer → harden.

### Process

**I locked in design decisions before any code was written.** Session 1 produced
`docs/PLAN.md` and `CLAUDE.md` with explicit choices: the `FileSystem`/`Session`
split, the `Map`-based child store, the error-class hierarchy, the stateless
path-based API, and the iterative DFS. These were saved to persistent memory (engram)
so later sessions could inherit them without me repeating the context.

**I reviewed every output before approving it.** Four deviations required
intervention:

| # | Deviation | How caught | Fix |
| - | --------- | ---------- | --- |
| 1 | `FileSystem` and `Session` collapsed into one stateful class | Reviewed RED scaffold against `docs/PLAN.md` §3 before any GREEN work | Issued correction prompt; refactored before implementing any method bodies |
| 2 | Recursive `find` DFS — call-stack overflow risk on deep trees | Requested explicit read-only analysis of the implementation | Approved proposed iterative fix; verified 174/174 still green |
| 3 | `stack.pop()!` non-null assertion in proposed DFS fix | Checked generated diff against `CLAUDE.md` (`no !`) | Rejected that version; narrowing form (`if (node === undefined) continue`) accepted instead |
| 4 | Chromium not installed; browser tests substituted with SSR/API checks | Playwright MCP failed at launch | Installed Chromium manually before Session 5 (E2E) prompt |

### Where AI was most effective

- **Mechanical codegen against a locked spec** — given a precise method contract
  (guard order, complexity annotation, JSDoc with `@throws`), Claude produced correct
  implementations on the first pass.
- **Exhaustive test enumeration** — generating one test case per documented edge case
  in `docs/PLAN.md §4` was faster and more complete than writing them by hand.
- **Boilerplate** — zod schemas, error mappers, typed fetch client, route handler
  stubs, Playwright config — all generated accurately.

### Where AI needed supervision

- **Architecture decisions** — the single-vs-split class default was wrong. Explicit
  upfront design (PLAN.md) was the necessary guard.
- **CLAUDE.md convention enforcement** — the `!` assertion and other style violations
  required human review of generated diffs against project-local rules.
- **Cross-session context** — without the engram memory and PLAN.md anchoring each
  session, the AI had no reliable continuity between prompts. Re-stating the
  constraints in each prompt was essential.

### Full session-by-session transcript

See [`docs/AI_TRANSCRIPT.md`](docs/AI_TRANSCRIPT.md).

---

## Deploying to Vercel

Set the project **Root Directory** to `web/`. `web/vercel.json` pins the build
command to `next build --webpack` (see §3 Build note). The in-memory singleton
caveat applies: a single serverless instance keeps its own tree; state resets on
cold start.
