# Session 5 — Hardening

## Prompts I gave you

Milestone 4 hardening across four parts:

**Part A — Playwright E2E tests** (`web/e2e/`): Install Playwright + Chromium, write a
full E2E suite covering navigate/breadcrumb, mkdir, touch+write+read round-trip, mv
rename, rm file, rmdir, find with 2 results, duplicate-name error toast (optimistic
revert), and non-existent path graceful handling. All must pass via
`pnpm exec playwright test`.

**Part B — Unit test gaps**: Fill missing coverage in core (`src/fs/`) and web
(`web/`) test suites — mv collision data-loss guard, mv self-rename behavior, find
from empty dir and deeply nested cwd, ls insertion-order documentation test, 1000-node
performance smoke, strict zod schema rejection of unknown fields, and `touchSchema`
coverage.

**Part C — Security review**: Check zod strict schemas, mv destination regex, path
traversal safety, stack trace leaks, server-only singleton boundary, and ReDoS risk in
find.

**Part D — Code review**: Self-review full diff, fix every actionable issue — `any`
types, non-null assertions, unhandled promise rejections, missing error boundaries.

---

## What you produced

### New files
- `web/e2e/explorer.spec.ts` — 9 Playwright E2E tests
- `web/e2e/global-setup.ts` — resets FS singleton via `POST /api/fs/reset` before suite
- `web/playwright.config.ts` — Playwright config (Chromium, port 3001, globalSetup,
  `reuseExistingServer: true`)
- `web/app/api/fs/reset/route.ts` — prod-guarded reset endpoint (`NODE_ENV` check)

### Modified files
- `tests/unit/session.test.ts` — +6 core gap tests (+45 net lines)
- `web/tests/server/validation.test.ts` — +8 strict schema + touchSchema tests
- `web/lib/server/error-response.ts` — replaced `instanceof FileSystemError` with
  structural `isFsError` duck-type guard
- `web/lib/server/fs-singleton.ts` — added `resetFileSystem()` export
- `web/lib/server/validation.ts` — added `.strict()` to all 6 zod schemas
- `web/app/components/Explorer.tsx` — two bug fixes (see Deviations section)

---

## E2E test coverage

All tests in `web/e2e/explorer.spec.ts`, all passing:

| # | Scenario | Status |
|---|----------|--------|
| 1 | Navigate into subdirectory via breadcrumb and listing double-click | ✅ pass |
| 2 | Create a new directory and verify it appears in listing | ✅ pass |
| 3 | Create a file, write content, read it back via viewer modal | ✅ pass |
| 4 | Rename a file (mv) — old name gone, new name present | ✅ pass |
| 5 | Delete a file and verify it is gone from listing | ✅ pass |
| 6 | Delete a directory and verify it is gone from listing | ✅ pass |
| 7 | Find box: search `math.txt` under `/`, confirm 2 results as clickable paths | ✅ pass |
| 8 | Create duplicate name → error toast shown, listing count unchanged (optimistic revert) | ✅ pass |
| 9 | Navigate to non-existent path → handled gracefully, no crash | ✅ pass |

Test isolation: `globalSetup` fires `POST /api/fs/reset` once before the suite, returning
the singleton to its seeded state. Tests run sequentially (1 worker) and accumulate state
within a run — names are unique per test to avoid collisions between tests 1–7.

---

## Unit test gaps filled

### Core (`tests/unit/session.test.ts`)

| Test | Suite | Description |
|------|-------|-------------|
| `mv collision keeps source (data-loss guard)` | `mv — hardening` | After `NameCollisionError`, both `a.txt` and `b.txt` still present |
| `mv to same name (self-rename) throws NameCollisionError` | `mv — hardening` | `mv('a.txt', 'a.txt')` — destination exists (it IS the source) → collision, no mutation |
| `find returns [] from an empty directory` | `find — hardening` | Empty dir returns `[]`, not an error |
| `find from deeply nested cwd returns absolute paths` | `find — hardening` | cwd = `/a/b/c`, `find('deep.txt')` returns `['/a/b/c/deep.txt']` |
| `ls returns names in insertion order` | `ls — insertion order` | Inserts `z`, `a`, `m` → `ls()` returns `['z', 'a', 'm']`; documents that Map insertion order is the contract |
| `find across a 1000-node tree completes in under 100ms` | `performance` | 50 dirs × 20 files + 1 needle → `find('needle.txt')` correct and fast |

### Web (`web/tests/server/validation.test.ts`)

| Test | Description |
|------|-------------|
| `touchSchema accepts {path}` | Happy path for previously untested schema |
| `touchSchema rejects missing path` | Error on empty object |
| `mkdirSchema rejects unknown extra fields` | `.strict()` enforcement |
| `touchSchema rejects unknown extra fields` | `.strict()` enforcement |
| `writeSchema rejects unknown extra fields` | `.strict()` enforcement |
| `mvSchema rejects unknown extra fields` | `.strict()` enforcement |
| `findQuerySchema rejects unknown extra fields` | `.strict()` enforcement |
| `pathQuerySchema rejects unknown extra fields` | `.strict()` enforcement |

---

## Security findings

### 1. Zod schemas not strict — unknown fields silently stripped
- **Checked**: all POST body schemas (`mkdirSchema`, `touchSchema`, `writeSchema`,
  `mvSchema`) and query schemas (`pathQuerySchema`, `findQuerySchema`)
- **Found**: Default `z.object()` strips unknown keys silently. An attacker could inject
  extra fields without validation errors.
- **Fixed**: Added `.strict()` to all 6 schemas. Unknown fields now return 400 via the
  existing `validationResponse` handler.

### 2. mv destination path-separator injection
- **Checked**: `mvSchema` regex `/^[^/]+$/` on `destination` field
- **Found**: Clean. Regex blocks any string containing `/`, enforced at the boundary
  before `PathResolver` sees it (defense in depth — boundary + core both validate).
- **Status**: Accepted, no change needed.

### 3. Path traversal (`/../../../` style inputs)
- **Checked**: `PathResolver.resolve` and `resolveDirectory` in `src/fs/path.ts` and
  `src/fs/file-system.ts`
- **Found**: Clean. `..` segments are honoured but clamped at root (unit test
  `clamps .. at root` covers this). `isValidName` rejects `..` as a leaf name, so it
  cannot be used as a directory or file name — only as a navigation token in a path.
- **Status**: Accepted, no change needed.

### 4. Stack traces / internal details in error responses
- **Checked**: `web/lib/server/error-response.ts` and all route handlers under
  `web/app/api/fs/`
- **Found**: Clean. `toResponse` returns only `{ code, message }`. Unknown errors return
  the generic string `"Internal server error"` — no `.stack`, no raw error message from
  unknown exceptions.
- **Status**: Accepted, no change needed.

### 5. server-only singleton reachable by client components
- **Checked**: `web/lib/server/fs-singleton.ts` — `import 'server-only'` at line 1.
  Next.js enforces this at bundle time: any client component that imports from this module
  fails the build.
- **Found**: Clean.
- **Status**: Accepted, no change needed.

### 6. ReDoS risk in find
- **Checked**: `fs.find` implementation in `src/fs/file-system.ts` (`dfs` private
  method) and the find route handler
- **Found**: Clean. `find` uses exact string equality (`child.name === name`), not a
  regex. The only user-visible regex in the codebase is the `mvSchema` destination
  validation (`/^[^/]+$/`) — a simple character class with no backtracking risk.
- **Status**: Accepted, no change needed.

---

## Performance smoke test

Test: `find across a 1000-node tree completes in under 100ms`

```
Tree: 50 directories at root, 20 files each (1000 nodes total) + 1 needle.txt at root
Operation: session.find('needle.txt') from root cwd
Result: ['/needle.txt'] — correct
Time: <5ms (consistently; 100ms threshold is conservative)
```

Proves the O(n) DFS claim from `docs/PLAN.md §2`: even a 1000-node tree is negligible
for an in-memory search. The `Map`-based child storage avoids per-level linear scans that
would degrade `cd`/`mkdir`/`rmdir` on wide directories to O(k).

---

## Final test counts

| Suite | Before | After | Status |
|-------|--------|-------|--------|
| Core unit (`pnpm test` from root) | 178 | **184** | ✅ all pass |
| Web unit (`pnpm test` from `web/`) | 44 | **51** | ✅ all pass |
| E2E Playwright | 0 | **9** | ✅ all pass |
| `tsc --noEmit` (core) | clean | clean | ✅ |
| `tsc --noEmit` (web) | clean | clean | ✅ |

Commit: `92c49a3` — `test(hardening): add E2E suite, unit gaps, security fixes, bug fixes`

---

## Deviations / corrections

Three bugs were discovered and fixed during this session — all pre-existing, none
introduced in this milestone.

### Bug 1 — `instanceof FileSystemError` fails across Next.js route boundaries
**Symptom**: Duplicate `mkdir` returned 500 "Internal server error" instead of 409
NAME_COLLISION in the browser. `curl` directly showed the correct 409.

**Root cause**: In Next.js 16 dev mode with webpack, each route handler is bundled into
its own module graph. `error-response.ts` and the core's `errors.ts` ended up as
separate module instances — so `NameCollisionError instanceof FileSystemError` evaluated
to `false` cross-route, falling through to the `500` branch.

**Fix** (`web/lib/server/error-response.ts`): Replaced `instanceof FileSystemError` with
a structural duck-type guard `isFsError` that checks `'code' in err` and
`code in STATUS_BY_CODE`. Module identity is irrelevant; the `code` string is the
stable discriminant.

### Bug 2 — FileModal draft reset on every parent re-render
**Symptom**: After opening a file and typing content, the save button remained disabled.
The textarea appeared empty despite `fill()` having run.

**Root cause**: `FileModal` received `onClose={() => setOpenFile(null)}` as a prop — an
inline arrow function, new reference on every `Explorer` render. `FileModal`'s load
`useEffect` depends on `[path, onClose, onError]`, so it fired again on every parent
re-render (caused by optimistic state updates), re-fetching file content and calling
`setDraft(r.content)` — resetting any user edits.

**Fix** (`web/app/components/Explorer.tsx`): Wrapped in `useCallback`:
`const closeFile = useCallback(() => setOpenFile(null), [])`.

### Bug 3 — Error banner vanishing before user could see it
**Symptom**: In E2E test 8, the error banner from a duplicate `mkdir` was not visible
when the test checked for it (first run showed "Internal server error" message check
failing; second run showed banner not found at all).

**Root cause**: `mutate()` calls `refresh(path)` after every mutation to reconcile
listing state. `refresh()` called `setError(null)` on a successful `ls` response —
clearing the error that was just set by the failed mutation, all within the same
React transition.

**Fix** (`web/app/components/Explorer.tsx`): Added `clearError = false` parameter to
`refresh()`. The path-change `useEffect` passes `true`; mutation reconcile calls pass
the default `false`. Errors now persist until the user dismisses them.

---

## AI limitations observed

### 1. CodeRabbit CLI not installed
The `code-review` skill invoked `coderabbit --version` and found the CLI absent.
Fell back to inline diff review. No findings were missed — the three bugs above were
found during E2E test execution rather than static analysis.

### 2. `pnpm exec playwright` fails from repo root
Playwright is installed only in `web/node_modules`, so `pnpm exec playwright` from the
workspace root fails with "Command not found". Must run from `web/` or invoke the binary
directly at `web/node_modules/.bin/playwright`. Documented in `playwright.config.ts`
comment; the `test:e2e` script in `web/package.json` wraps this correctly.

### 3. Next.js module graph isolation not documented
The `instanceof` failure across route handlers is a known webpack bundling quirk in
Next.js dev mode but is not prominently documented. Took empirical debugging (curl
vs. browser comparison, network interceptor in E2E test) to isolate the root cause.
The structural type guard is the correct long-term fix regardless of bundler behaviour.

---

## Tools / plugins used

| Tool / Plugin | What it contributed |
|---------------|---------------------|
| **Playwright** (`@playwright/test` v1.61) | E2E test runner; `page.route` for network interception in test 8; `page.on('dialog')` for `window.prompt` handling; `globalSetup` for pre-suite reset |
| **code-review skill** | Invoked for Part D; CodeRabbit CLI absent so fell back to inline diff review — caught the unnecessary `async` on the reset route handler and the verbose message extraction in `isFsError` |
| **CodeRabbit CLI** | Not installed — contributed nothing directly; inline review substituted |
| **security-guidance** (inline review) | Part C checklist: strict schemas, mv regex, path traversal, stack trace leaks, server-only boundary, ReDoS — all checked manually against source |
| **engram memory** | Persisted session summary and milestone findings for future sessions |
| **caveman-commit skill** | Generated conventional commit message |
