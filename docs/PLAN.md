# In-Memory Filesystem — Plan

Planning document for the Material Security takehome. No implementation code yet; this
defines acceptance criteria, the data model and its complexity, the SOLID mapping, edge
cases, the chosen extension, and the build milestones.

**Stack (verified current via Context7):** Next.js 16.2.x App Router (route handlers expose
`async GET/POST`, `params` is a `Promise` that must be awaited, responses use
`Response.json()`), React 19, TypeScript 6, Node.js 24, Vitest 4 (`defineConfig` from
`vitest/config`, `environment: 'node'`, `expect(fn).toThrow(/regex/)`, v8 coverage).

---

## 1. Acceptance Criteria

Each required capability, restated as a testable criterion.

- **cd** — Given a child directory name, `..`, or `/`, the session's current working
  directory moves accordingly. Moving into a non-existent name or into a file throws.
- **pwd** — Returns the absolute path of the current working directory as a string, root
  rendered as `/` and nested paths as `/a/b/c` (no trailing slash).
- **mkdir** — Creates a new directory whose parent is the current working directory. A name
  that already exists in the cwd throws a collision error.
- **ls** — Returns the names of the current working directory's children as a `string[]`
  (order: insertion order; deterministic for tests).
- **rmdir** — Removes a directory that is a direct child of the cwd. Removing a name that is
  not a child, is a file, or is the root throws.
- **touch** — Creates a new empty file in the current working directory. Collision throws.
- **write** — Writes (replaces) the contents of an existing file in the cwd. Writing to a
  directory, or to a non-existent name, throws.
- **read** — Returns the string contents of a file in the cwd. Reading a directory or a
  missing name throws.
- **mv** — Renames/moves a file within the same directory (per the prompt's "in the same
  directory"). Moving onto an existing name throws a collision (extension may auto-rename).
- **find** — Given a name, returns every file/directory in the cwd's **subtree** (recursive)
  whose name matches exactly, each reported with its absolute path. Empty result is `[]`,
  not an error.

Initial state: the only directory is root `/`; the current working directory points at root.

---

## 2. Data Structure & Complexity

### Model

A tree of nodes with parent pointers and `Map`-based children.

```
abstract FileNode {
  name: string
  parent: DirectoryNode | null   // null only for root
}

DirectoryNode extends FileNode {
  children: Map<string, FileNode>   // key = child name
}

FileLeaf extends FileNode {
  content: string
}
```

- **Parent pointers** make `pwd` and `..` traversal O(depth) without an external path stack,
  and keep the session state to a single `cwd` reference.
- **`Map<string, FileNode>` children** give O(1) average lookup, insert, delete, and
  existence (collision) checks by name.

### Per-operation complexity

`d` = depth of cwd, `k` = number of children in a directory, `n` = number of nodes in the
subtree being searched.

| Op    | Time          | Space  | Notes |
|-------|---------------|--------|-------|
| cd    | O(1)          | O(1)   | Map lookup of child, or follow `parent`. |
| pwd   | O(d)          | O(d)   | Walk parent pointers to root, join names. |
| mkdir | O(1)          | O(1)   | Collision check + Map insert. |
| ls    | O(k)          | O(k)   | Materialize child names. |
| rmdir | O(1)          | O(1)   | Map lookup + delete (plus child-type checks). |
| touch | O(1)          | O(1)   | Collision check + Map insert. |
| write | O(1)*         | O(m)   | Replace content reference; *string of length m costs O(m) to store. |
| read  | O(1)          | O(1)   | Return content reference. |
| mv    | O(1)          | O(1)   | Collision check + delete + re-insert under new key. |
| find  | O(n)          | O(n)   | DFS over subtree; must visit every node to match by name. |

### Map vs Array — justification

With an `Array<FileNode>`, name lookup, collision detection, removal, and rename are each
O(k) linear scans, making mkdir/rmdir/mv/cd O(k) and degrading toward O(k²) for batch
operations on wide directories. A `Map` keyed by name makes those O(1) average. The
assignment explicitly asks for behavior "under moderately high volume," and wide directories
are the common high-volume shape — so `Map` is the scalable choice. The only thing an array
preserves for free is order; `Map` also preserves insertion order in JS, so `ls` stays
deterministic without extra bookkeeping.

---

## 3. SOLID Mapping

- **Single Responsibility** — `FileNode`/`DirectoryNode`/`FileLeaf` model structure only.
  `FileSystem` owns tree invariants and **stateless, explicit-target** operations (every
  method is told which directory to act in); it holds **no cwd**. `Session` owns the
  current-working-directory navigation state and the shell API, delegating all structural
  work to `FileSystem`. The web route handlers own HTTP translation. No class mixes
  structure, navigation state, and transport. Because `FileSystem` is stateless, one shared
  server-side tree can back many independent `Session`s (each with its own cwd) — the
  foundation the In-Browser File Explorer extension builds on.
- **Open/Closed** — New node kinds (symlink, hardlink) or new operations are added by
  extending the node hierarchy or adding methods, without modifying existing nodes. The
  error hierarchy extends the same way.
- **Liskov Substitution** — Anywhere a `FileNode` is accepted, any subtype works. Type-narrow
  to `DirectoryNode`/`FileLeaf` via explicit guards before directory- or file-only ops;
  callers never assume a leaf where a directory is required.
- **Interface Segregation** — Read paths depend only on read methods; mutation paths on
  mutation methods. The web layer consumes a focused facade (`ls`/`read`/`mkdir`/…), not the
  raw node internals, so the `Map` is never leaked across the boundary.
- **Dependency Inversion** — `Session` and the web layer depend on the `FileSystem` facade
  (an interface), not on concrete node classes. The route handlers depend on the abstraction;
  the in-memory implementation is the swappable detail (a persistent backend could replace it).

---

## 4. Edge & Error Cases (per operation)

Errors are thrown as a typed hierarchy (see §6): `FileSystemError` →
`NotFoundError`, `NotADirectoryError`, `NotAFileError`, `NameCollisionError`,
`InvalidNameError`, `RemoveRootError`.

- **cd**: target name not found → `NotFoundError`; target is a file → `NotADirectoryError`;
  `..` at root → no-op (stays at root, documented). `.` → no-op.
- **pwd**: none (total function). Root renders as `/`.
- **mkdir**: name already exists (file or dir) → `NameCollisionError`; empty/`/`/`.`/`..`
  or name containing `/` → `InvalidNameError`.
- **ls**: cwd is always a directory by construction, so no error; empty dir → `[]`.
- **rmdir**: name not a child → `NotFoundError`; child is a file → `NotADirectoryError`;
  target is root → `RemoveRootError`. (Non-empty dir removal: documented decision — allow
  recursive delete, since the node owns its subtree; called out in README tradeoffs.)
- **touch**: name already exists → `NameCollisionError`; invalid name → `InvalidNameError`.
- **write**: name not found → `NotFoundError`; target is a directory → `NotAFileError`.
- **read**: name not found → `NotFoundError`; target is a directory → `NotAFileError`.
- **mv**: source not found → `NotFoundError`; destination name already exists →
  `NameCollisionError`; invalid destination name → `InvalidNameError`; source is not a file
  (per prompt scope, files only) → `NotAFileError`.
- **find**: name not found anywhere in subtree → `[]` (not an error); matches return each
  node's absolute path including the cwd-rooted match itself if it equals the name.

---

## 5. Extension Recommendation

**Chosen: In-Browser File Explorer + a light slice of Operations on Paths.**

### Comparison

| Extension          | Depth of design signal | Fit to my stack | Risk |
|--------------------|------------------------|-----------------|------|
| **File Explorer**  | High — forces a clean facade, API boundary, async UI, error mapping | Native (Next.js/React/TS) | Medium, time-boxable |
| Move/Copy + merge  | High on algorithms (collision/merge), low on architecture | Pure TS, no UI | Medium |
| Operations on paths | Medium — path parser, `..`/absolute resolution | Pure TS | Low |
| Walk subtree       | Medium — visitor + prune callback | Pure TS | Low |

### Justification

The In-Browser File Explorer is the strongest match for a Next.js/React/TypeScript stack:
it forces the core to expose a clean, transport-agnostic facade (good for the SOLID story),
exercises the App Router route-handler API (async handlers, awaited `params`,
`Response.json()`), and maps the typed error hierarchy onto HTTP status codes — exactly the
"production code we'd want" the rubric asks for. The browser holds no filesystem state; it
calls backend APIs that wrap the in-memory FS as a module singleton.

A **light slice of Operations on Paths** (relative `..`, absolute `/a/b`, and resolving a
path to a node) is added because the explorer needs it anyway — clicking into nested folders
and breadcrumb navigation are path operations. I intentionally exclude auto-creating
intermediate directories and full path-based mutation as YAGNI for the time box; they are
listed as future work in the README.

---

## 6. Repo Layout, Tooling & Milestones

### Layout

```
.
├── docs/
│   └── PLAN.md
├── src/
│   ├── fs/
│   │   ├── nodes.ts          # FileNode, DirectoryNode, FileLeaf
│   │   ├── errors.ts         # FileSystemError hierarchy
│   │   ├── file-system.ts    # FileSystem facade: tree invariants, traversal, name validation
│   │   ├── session.ts        # Session: cwd state + cd/pwd/mkdir/ls/rmdir/touch/write/read/mv/find
│   │   └── path.ts           # path slice: parse + resolve (.., absolute)
│   └── web/                  # Next.js App Router
│       ├── app/
│       │   ├── page.tsx              # RSC shell
│       │   ├── explorer/             # client tree component
│       │   └── api/fs/[...op]/route.ts  # route handlers over module-singleton FS
│       └── lib/fs-singleton.ts
├── tests/
│   ├── unit/                 # *.test.ts (Vitest, node env)
│   └── ...
├── CLAUDE.md
├── README.md                 # how to run/test, tradeoffs, 2+ future extensions
├── tsconfig.json             # strict, no implicit any
├── vitest.config.ts
├── eslint.config.js          # flat config
├── .prettierrc
└── package.json
```

### Tooling

- **TypeScript 6** — `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`;
  `Map.get` returns `T | undefined`, so undefined is handled at every lookup. No `any`.
- **Vitest 4** — `environment: 'node'` for the core; optional browser project later for the
  explorer. Coverage via v8 with thresholds. Error assertions via `toThrow(SpecificError)`.
- **ESLint 9** — flat config, `@typescript-eslint` with type-aware rules; ban `any`.
- **Prettier** — formatting only; ESLint handles correctness.

### Milestones → the 6 prompts

1. **Plan** (this document) + CLAUDE.md + memory of decisions. ✓
2. **Core model** — `nodes.ts`, `errors.ts`, `file-system.ts` with TDD; tree invariants and
   name validation.
3. **Session ops + tests** — `session.ts` implementing all 10 commands; full Vitest suite
   covering happy paths and every §4 edge case.
4. **Extension: web explorer** — `fs-singleton.ts`, route handlers, RSC shell, client tree;
   error→HTTP mapping.
5. **Paths slice** — `path.ts` (`..`, absolute, resolve-to-node); wire into cd and the
   explorer breadcrumb.
6. **Polish + README** — README (run/test, tradeoffs, 2 future extensions with code-change
   bullets), AI transcript, final refactor pass.
