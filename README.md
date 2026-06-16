# In-Memory Filesystem + In-Browser File Explorer

A two-part project:

- **Part 1 — core (`src/fs/`):** a strict-TypeScript in-memory filesystem. A pure
  node tree (`DirectoryNode`/`FileNode`) with parent pointers and `Map` children,
  a stateless `FileSystem` facade, a thin navigation `Session`, an injectable
  `PathResolver`, and a typed `FileSystemError` hierarchy. See `CLAUDE.md` and
  `docs/PLAN.md`.
- **Part 2 — web explorer (`web/`):** a Next.js App Router app over the Part-1
  core. The browser holds **no** filesystem state; it calls Route Handlers under
  `/api/fs` that wrap a single server-side `FileSystem` singleton.

## Run

```bash
pnpm install

# Part 1 — core tests
pnpm test

# Part 2 — web explorer
pnpm --filter web dev    # http://localhost:3000
```

Open <http://localhost:3000>. The app seeds a demo tree so every feature works
immediately:

```text
/school/homework/math.txt
/school/notes.txt
/docs/math.txt           # duplicate name -> find("math.txt") returns 2
```

## Part 2 architecture

- **Stateless, path-based API.** Every request carries a path (absolute or
  relative with `.`/`..`); the server resolves it against the shared FS root via
  the Part-1 `PathResolver`. No per-client session — "current directory" lives in
  the `?path=` URL search param on the client only. See
  [`docs/adr/0001-fs-explorer-boundary.md`](docs/adr/0001-fs-explorer-boundary.md).

- **Endpoints** (all under `/api/fs`, zod-validated):

  | Method | Route | Purpose |
  |--------|-------|---------|
  | GET | `ls?path=` | list a directory (entries with `kind`) |
  | GET | `read?path=` | read a file |
  | GET | `find?path=&name=` | exact-name search in a subtree |
  | POST | `mkdir` `{path}` | create a directory |
  | POST | `touch` `{path}` | create a file |
  | POST | `write` `{path,content}` | replace file content |
  | POST | `mv` `{path,destination}` | rename a file in place |
  | DELETE | `rmdir?path=` | remove a directory |
  | DELETE | `rm?path=` | remove a file |

- **One error mapper.** `web/lib/server/error-response.ts` maps every
  `FileSystemError` code to an HTTP status (404/409/400) in one place. The typed
  client (`web/lib/api-client.ts`) throws `FsApiError` carrying `code` + `status`;
  the UI branches on `code`, never on message text.

- **React 19 client.** Breadcrumb, directory listing, create/delete/rename, a file
  viewer/editor modal, and a find box. `useTransition` for navigation + mutations,
  `useOptimistic` for create/delete. Keyboard-navigable and accessible.

## Singleton / persistence tradeoff

The filesystem lives in process memory (one singleton). It **resets on restart**
and is **not** shared across multiple server instances / serverless cold starts —
fine for a single-process demo. For production, back the singleton with a durable
store behind the same `FileSystem` facade; call sites do not change.

## Deploying to Vercel

Set the project **Root Directory** to `web/`. `web/vercel.json` pins the build
command to `next build --webpack` (see the build note below). The in-memory
singleton caveat above applies: a single serverless instance keeps its own tree,
and state resets on cold start.

## Build note

The web build uses webpack (`next build --webpack`) with
`experimental.extensionAlias` so the core's NodeNext `./x.js` import specifiers
resolve to `./x.ts` source — letting `web/` import the Part-1 core unmodified.
This is a build-tooling detail only; the runtime architecture is unaffected.
