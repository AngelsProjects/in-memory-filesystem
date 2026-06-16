# In-Browser File Explorer — Design (Part 2)

**Date:** 2026-06-16
**Status:** Approved (pending spec review)

## Goal

A web file explorer over the Part-1 in-memory filesystem. **The browser holds NO
filesystem state.** It calls backend APIs that wrap the core `FileSystem`. All
structure, navigation resolution, and mutation happen server-side.

## Core principle: stateless, path-based API

The Part-1 `Session` holds a current working directory; an HTTP API has no natural
per-client cwd. We therefore do **not** use `Session` server-side and do **not**
keep per-client session state. Instead:

- Every request carries a **path** (absolute `/a/b`, or relative with `.`/`..`).
- Each Route Handler resolves that path against the single shared `FileSystem.root`
  fresh, using the existing `PathResolver` (reuse, never duplicate resolution).
- "Current directory" is a **client display concern** only — the breadcrumb is
  derived from the path string in the browser. There is no `pwd`/`cd` endpoint.

This is the cleanest expression of the spec's "browser holds no state" mandate.

## Architecture

```
repo/
  src/fs/                 Part 1 core (unchanged except small additive removeFile)
  web/                    Next.js 16.2 App Router app (own toolchain)
    app/
      api/fs/
        ls/route.ts       GET
        read/route.ts     GET
        find/route.ts     GET
        mkdir/route.ts    POST
        touch/route.ts    POST
        write/route.ts    POST
        mv/route.ts       POST
        rmdir/route.ts    DELETE
        rm/route.ts       DELETE   (file delete — see below)
      page.tsx            Client explorer UI
    components/           UI pieces
    lib/
      server/
        fs-singleton.ts   The one shared FileSystem (server process scope)
        path-ops.ts       split path -> (parentDir, leafName) via PathResolver
        error-response.ts  ONE FileSystemError -> HTTP mapper (DRY)
        validation.ts     zod schemas per endpoint
      api-client.ts       Typed fetch client (one fn per endpoint)
      types.ts            Shared request/response types
  docs/adr/0001-fs-explorer-boundary.md
```

`web/` is a separate folder so Next's tsconfig/eslint/test toolchain does not
collide with Part-1's strict node + Vitest config. A pnpm workspace links them;
`web` imports the core from `../src/fs`.

### The singleton

`lib/server/fs-singleton.ts` lazily constructs **one** `FileSystem` at module
scope and seeds a demo tree. Module scope ⇒ one tree per server process, shared
across all requests and clients.

**Seed tree (minimum — lets a reviewer demo every feature with no manual setup):**

```text
/school/homework/            (nested dirs)
/school/homework/math.txt    (with content)
/school/notes.txt            (with content)
/docs/math.txt               (same name as the homework one)
```

The duplicate `math.txt` name (in `/school/homework` and `/docs`) means
`find('math.txt')` returns **2 results** — demonstrates find directly.

**Tradeoff (documented in README + ADR):**
- State lives in process memory: it resets on server restart and is **not** shared
  across multiple server instances / serverless cold starts. Acceptable for a
  take-home / single-process `npm run dev` and a single Vercel instance.
- Production swap path: replace the singleton's storage with a durable store
  (Redis/DB) behind the same `FileSystem` facade — call sites unchanged.

## API surface

All routes under `/api/fs`. All errors flow through the one mapper. All inputs
validated with zod (reject unknown shapes -> 400).

| Method | Route | Input | Core call (after path-ops) | Success body |
|--------|-------|-------|----------------------------|--------------|
| GET | `/api/fs/ls` | `?path` | `resolveDirectory(root,path)` -> `list` | `{ entries: Entry[] }` |
| GET | `/api/fs/read` | `?path` | parent+leaf -> `readFile` | `{ content: string }` |
| GET | `/api/fs/find` | `?path&name` | `resolveDirectory` -> `find` | `{ matches: string[] }` |
| POST | `/api/fs/mkdir` | `{path}` | parent+leaf -> `makeDirectory` | `{ ok: true }` |
| POST | `/api/fs/touch` | `{path}` | parent+leaf -> `createFile` | `{ ok: true }` |
| POST | `/api/fs/write` | `{path,content}` | parent+leaf -> `writeFile` | `{ ok: true }` |
| POST | `/api/fs/mv` | `{path,destination}` | parent+leaf -> `move` | `{ ok: true }` |
| DELETE | `/api/fs/rmdir` | `?path` | parent+leaf -> `removeDirectory` | `{ ok: true }` |
| DELETE | `/api/fs/rm` | `?path` | parent+leaf -> `removeFile` | `{ ok: true }` |

`Entry = { name: string; kind: 'file' | 'dir' }`. `ls` reports kind per child so
the UI can render icons and pick the right delete endpoint — derived from the
resolved `DirectoryNode` children (`isDirectory()`), not stored client-side.

### `find` and `mv` path semantics

- `find` searches the subtree of the resolved dir; matches are absolute paths
  (already produced by core `find`).
- `mv` per Part-1 scope renames a **file within its directory**. API takes the
  file's full `path` and a plain `destination` name (no `/`). path-ops yields the
  parent dir + source leaf; `destination` is validated as a plain name by core.

### File deletion (`rm`)

Spec's `DELETE` is `rmdir` (directories). For UI coherence (you can create files,
so you must be able to delete them) we add a minimal, additive core method:

```ts
// FileSystem
public removeFile(dir: DirectoryNode, name: string): void {
  this.requireFile(dir, name); // throws NotFoundError / IsADirectoryError
  dir.removeChild(name);
}
```

Exposed as `DELETE /api/fs/rm?path=`. The UI presents one "delete" action and
chooses `rmdir` vs `rm` from the entry's `kind`.

## Shared server pieces (DRY)

### path-ops

```ts
// Reuses PathResolver.split + FileSystem.resolveDirectory. No new resolution logic.
function parentAndLeaf(fs, path): { dir: DirectoryNode; leaf: string }
```
Splits path into segments, takes the last as `leaf`, resolves the parent path
(all-but-last, or `/` if none) to a `DirectoryNode` via `fs.resolveDirectory`.
Empty leaf (e.g. path `/`) -> `InvalidPathError` (consistent with core).

### error-response (the single mapper)

```ts
const STATUS: Record<FileSystemErrorCode, number> = {
  NOT_FOUND: 404,
  INVALID_PATH: 400,
  NAME_COLLISION: 409,
  IS_A_DIRECTORY: 409,
  NOT_A_DIRECTORY: 409,
  NOT_A_CHILD: 409,
  REMOVE_ROOT: 409,
};
function toResponse(err: unknown): Response // FileSystemError -> {error:{code,message}}+status
```
Unknown (non-`FileSystemError`) errors -> 500. zod failures -> 400 with issues.
This is the ONLY place HTTP status logic for FS errors lives.

### validation (zod) — `mv` destination

Belt-and-suspenders: validate the `mv` destination at the **boundary** as well as
in the core. The zod schema rejects path separators before the request reaches
core:

```ts
destination: z.string().min(1).regex(/^[^/]+$/, 'destination must be a plain name with no path separators')
```

Core still independently validates (`assertValidName`) — two layers.

### Typed API client (`lib/api-client.ts`)

One function per endpoint, fully typed args/returns, no `any`. On non-2xx it
parses `{error:{code,message}}` and throws a typed `FsApiError` carrying `code`
and `status` so the UI branches on `code`, never on message text.

## Client UI (`app/page.tsx` + components)

Single-page explorer. State held: the **current path** being viewed (URL-backed),
the listing, and transient UI (open file, dialogs). No FS tree mirrored client-side.

**URL state:** the current path is the `?path=` **search param**, read via
`useSearchParams` and updated via `useRouter().push` from `next/navigation`. No
dynamic route segments. Navigation = push a new `?path=`; breadcrumb/back work via
the URL. Missing/empty `?path=` defaults to `/`.

Components:
- **Breadcrumb** — segments of the current path; click an ancestor to navigate.
- **Listing** — table of entries (name, kind icon), keyboard-navigable rows;
  double-click/Enter on a dir navigates, on a file opens the viewer.
- **Toolbar** — New File, New Directory (prompt for name -> POST under current path).
- **Row actions** — Rename (mv), Delete (rmdir/rm by kind).
- **File viewer/editor** — modal: GET read -> textarea -> Save = POST write.
- **Find box** — name input -> GET find under current path -> clickable result paths.

React 19 usage:
- `useTransition` wraps navigation + mutations (pending UI without blocking input).
- `useOptimistic` for create/delete in the listing (instant add/remove, reconcile
  on server response; revert + toast on `FsApiError`).

Accessibility: semantic roles, focus management in the modal (trap + restore),
full keyboard operation (arrow keys in listing, Enter/Escape in dialogs), visible
focus rings, `aria-live` for async errors.

Visual layer built with `frontend-design` + `ui-ux-pro-max` — clean, not generic.

## Error handling (end to end)

Core throws `FileSystemError` subclass -> Route Handler catches -> single mapper
-> JSON `{error:{code,message}}` + status -> client parses -> `FsApiError` ->
UI shows inline/toast message and reverts optimistic state. Branching is on
`code` everywhere; message text is display-only.

## Testing (TDD, Vitest)

In `web/`, `environment: 'node'` for server units:
1. **error-response** — every `FileSystemErrorCode` maps to its status; unknown -> 500.
2. **path-ops** — `/a/b/c` -> (dir `/a/b`, leaf `c`); `/x` -> (root, `x`); `/` -> InvalidPath.
3. **validation** — zod schemas accept valid, reject missing/extra/typed-wrong (-> 400).
4. **Route Handlers** — drive each handler against a fresh singleton: happy path +
   representative error per endpoint (e.g. mkdir collision -> 409, read missing -> 404,
   mkdir invalid name -> 400, rmdir root -> 409).
5. **api-client** — typed throws on non-2xx; parses `code`.

Part-1 core gets one new test: `removeFile` happy path + `removeFile` on a directory
-> `IsADirectoryError`.

## Deploy-readiness

`vercel` plugin check: App Router build passes, no node-only APIs in client, the
singleton is server-only (`import 'server-only'` in fs-singleton). README documents
the in-memory/singleton caveat for serverless.

## Deliverables

- Working app via `npm run dev` (in `web/`).
- Typed API client (`lib/api-client.ts`).
- ADR `docs/adr/0001-fs-explorer-boundary.md` — why the browser is stateless.
- README section: singleton/persistence tradeoff.
- Commit via `commit-commands`.

## Out of scope (YAGNI)

- Per-client sessions / auth / multi-user isolation.
- Recursive file move across directories (Part-1 `mv` is in-directory rename).
- Durable persistence (documented as the swap path, not built).
- Server Actions (Route Handlers only, per spec).
