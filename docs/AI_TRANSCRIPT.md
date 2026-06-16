# AI Transcript — Material Security Takehome

## Overview

This project was built using **Claude Code** across five sessions following a
deliberate multi-prompt chain: lock design decisions → scaffold failing tests (RED)
→ implement to green (GREEN) → build the web explorer → harden with E2E + security
review. Each session had a bounded scope; design decisions were persisted to
external memory (engram) and `docs/PLAN.md` so later sessions could inherit context
without re-stating everything in each prompt.

The discipline that mattered most: **locking in the architecture before any code was
written** (Session 1), and **reviewing every output against the locked spec before
approving it** (catching four deviations across Sessions 2–5).

Full session logs in [`docs/transcript/`](transcript/).

---

## Session 1 — Bootstrap & Research

**Goal:** Produce `docs/PLAN.md` and `CLAUDE.md`. No implementation code.

### Key prompts

1. **Planning kickoff** — enter brainstorming mode (superpowers skill) before any
   code; pull current docs via context7 for Next.js 16.2, React 19, TypeScript 6,
   Node 24, Vitest 4. Produce `docs/PLAN.md` covering: acceptance criteria for all
   10 commands, per-operation Big-O, SOLID mapping, edge/error cases, extension
   recommendation, repo layout + milestones.

2. **Transcript export** — write `docs/transcript/session-1-bootstrap.md`.

### Decisions made

- **API surface:** Pure node tree + thin `Session` wrapper. `FileSystem` is
  stateless (explicit-target methods, no cwd); `Session` owns cwd and the shell API.
  One shared `FileSystem` instance can back many `Session`s.
- **Error strategy:** Custom error class hierarchy — `FileSystemError` base + 7
  typed subclasses with stable `code` strings. Callers branch on class or `code`,
  never message text.
- **Web layer:** Next.js Route Handlers + Server Component shell + React 19 client.
  Browser holds no state; calls backend APIs. Stateless, path-based: each request
  carries an absolute/relative path resolved server-side.
- **find semantics:** Recursive subtree, O(n), exact name match, empty result = `[]`
  (not an error).
- **Extension scope:** In-Browser File Explorer + light Operations on Paths slice
  (`..`, absolute, resolve-to-node). Explicitly excluded: auto-creating intermediate
  dirs, full path mutation.
- **Tooling:** TS 6 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
  no `any`), named exports only, full JSDoc with `@throws`, Vitest 4, ESLint 9 flat.

### What Claude produced

- `docs/PLAN.md` — planning doc with all six required sections.
- `CLAUDE.md` — binding repo conventions.
- `docs/transcript/session-1-bootstrap.md`.
- Engram memory observation (id 51) persisting all locked decisions for later
  sessions.

### Deviations / limitations

- Could not authenticate to GitHub (`GITHUB_TOKEN` invalid); flagged proactively
  rather than silently failing.
- context7 had no exact Next.js 16.2.9 index (newest was 16.2.2); noted as
  immaterial since the route-handler API has been stable since v15.
- Several ambiguous assignment details (find depth, non-empty rmdir, `..` at root)
  were surfaced as explicit questions rather than silently guessed.

---

## Session 2 — Core Design & TDD Scaffolding

**Goal:** Scaffold the full TypeScript source tree + failing Vitest suite (RED
phase); implement all method bodies (GREEN); apply iterative DFS fix.

### Key prompts

1. **RED scaffold** — read `docs/PLAN.md` and `CLAUDE.md`, scaffold source tree
   (`nodes.ts`, `errors.ts`, `clock.ts`, `path.ts`, `file-system.ts`, `session.ts`)
   and a comprehensive failing suite. Method bodies are stubs throwing `"not
   implemented"`. TDD skill enforced.

2. **Architecture correction** — caught that `cwd` and the shell API were placed on
   `FileSystem`, collapsing the design into the rejected single-stateful-class
   pattern. Issued a refactor prompt: split before any GREEN work begins.

3. **GREEN phase** — implement all method bodies per the TDD scaffold. Cover every
   §4 edge case. No `any`, no `!`, Map-based O(1) lookups, parent-pointer `pwd`.

4. **Read-only DFS analysis** — request analysis of `find` recursion risk; no code
   changes yet.

5. **Apply DFS fix** — approve explicit-stack iterative DFS; verify 174/174 green;
   commit.

### The architecture deviation (most important catch of the project)

**What happened:** The initial scaffold placed `cwd` and the full shell API on
`FileSystem` — the single-stateful-class design that was explicitly rejected in
Session 1 and stored in both `docs/PLAN.md §3` and engram memory.

**How caught:** Reviewed the skeleton against `docs/PLAN.md §3` before approving any
GREEN work. The constraint was in the prompt context and in the plan file; the AI
still defaulted to the simpler design.

**Fix:** A dedicated refactor commit (`a40fe3c`) before any method bodies:
- `FileSystem` rewritten fully stateless — all methods take explicit `DirectoryNode`
  arg; `cwd` removed entirely.
- New `Session` class owns `cwd`, exposes shell API, delegates to `FileSystem`.
- `docs/PLAN.md §3` updated to document the split explicitly.
- Test suite split: navigation/cwd tests → `session.test.ts`; structural tests →
  `file-system.test.ts`.
- New "two sessions share one `FileSystem`, separate cwd" test validates the
  architectural intent.
- RED state re-confirmed: 145 failing / 29 passing, zero false positives.

### Test results

| Phase | Passing | Failing | Total |
| ----- | ------- | ------- | ----- |
| After RED scaffold | 29 | 93 | 122 |
| After architecture refactor (pre-GREEN) | 29 | 145 | 174 |
| After full GREEN + DFS fix | 174 | 0 | 174 |

### Limitations observed

- Defaulted to simpler single-class design despite explicit instruction in context
  and plan file.
- Left dead code (commented-out block) in a committed method body; caught and cleaned
  up same session.
- Did not spontaneously flag the recursion risk in `find`; only surfaced when user
  explicitly requested the read-only analysis.

---

## Session 3 — Core Implementation

**Goal:** Implement all method bodies (GREEN continuation), apply DFS fix, implement
`move` with correct collision-guard ordering.

### Key prompts

1. **GREEN implementation** — implement method bodies across all `src/fs/` files,
   following the TDD scaffold. Full JSDoc with `@throws`, no `any`, no `!`.

2. **DFS fix** — recursive `dfs` → explicit-stack iterative; same O(n), same output
   order, no stack overflow risk.

3. **`move` + collision-guard ordering test** — implement `move` with guard order
   `NotFoundError → IsADirectoryError → InvalidPathError → NameCollisionError`,
   collision check firing *before* `removeChild` (prevents data loss). Add regression
   test asserting source still exists after `NameCollisionError`.

### `!` non-null assertion deviation

**What happened:** First draft of the iterative DFS included `stack.pop()!` — a
non-null assertion explicitly banned by `CLAUDE.md`.

**How caught:** Reviewed generated diff against `CLAUDE.md` rule ("No non-null
assertions as a shortcut").

**Fix:** Capture `pop()` into a const, guard with `if (node === undefined) continue`,
use the narrowed variable. Zero runtime cost.

### Big-O complexity achieved

| Op | Time | Space | Notes |
| -- | ---- | ----- | ----- |
| cd | O(1) | O(1) | Map lookup of child, or follow `parent`. |
| pwd | O(d) | O(d) | Walk parent pointers to root, join names. |
| mkdir | O(1) | O(1) | Collision check + Map insert. |
| ls | O(k) | O(k) | Materialize child names. |
| rmdir | O(1) | O(1) | Map lookup + delete (plus child-type checks). |
| touch | O(1) | O(1) | Collision check + Map insert. |
| write | O(1)* | O(m) | Replace content reference. |
| read | O(1) | O(1) | Return content reference. |
| mv | O(1)+O(m) | O(m) | Collision check + delete + re-insert under new key. |
| find | O(n) | O(n) | Iterative DFS; must visit every node to match by name. |

### Security properties confirmed

1. **Prototype-pollution prevention** — `Map<string, FileSystemNode>` for children;
   `__proto__` and `constructor` are inert keys.
2. **Path-traversal prevention** — `PathResolver.isValidName` rejects any name
   containing `/`. Core methods accept `DirectoryNode` references, not string paths.
3. **`..`-at-root clamping** — `PathResolver.resolve` treats `..` from root as a
   no-op (stays at root). Enforced at the resolver level, not scattered.

### Test results

175 / 175 passing. `tsc --noEmit` clean. Tag `core-complete`.

---

## Session 4 — In-Browser File Explorer

**Goal:** Build `web/` — Next.js App Router explorer over the Part-1 core, with
stateless path-based API, Route Handlers, typed client, and React 19 UI.

### Key prompts

1. **Explorer brief** — build Part 2. Hard constraint: browser holds NO filesystem
   state. Enforce decoupling boundary, Route Handlers under `/api/fs`, zod
   validation, single error mapper, reuse `PathResolver`, accessible React 19 client,
   typed API client, ADR.

2. **Radio-button decisions** (via brainstorming skill):
   - API state: stateless, path-based — no server cwd, no per-client session.
   - Transport: Route Handlers only (per spec wording), typed fetch client.
   - App location: `web/` subfolder with own toolchain, pnpm workspace.
   - File deletion: add `rm` endpoint + `FileSystem.removeFile` so UI can delete files.

3. **Spec review — approved with 3 additions:**
   - Seed tree: `/school/homework/math.txt`, `/school/notes.txt`, `/docs/math.txt`.
   - `mvSchema` zod regex: `z.string().min(1).regex(/^[^/]+$/)` — boundary + core
     both validate (defense in depth).
   - URL state: `?path=` search param via `useSearchParams` + `useRouter`.

4. **Merge to main** — `feat/fs-explorer` branch merged with `--no-ff`.

### What Claude produced

Part-1 core (additive): `FileSystem.removeFile(dir, name)` + test file.

Web app (`web/`): Route Handlers for all 9 endpoints; `fs-singleton.ts` (seeded,
`server-only`); `path-ops.ts` (`parentAndLeaf` helper); `error-response.ts` (single
error mapper); `validation.ts` (zod schemas); `handlers.ts` (request→core glue);
typed `api-client.ts`; `Explorer`, `Breadcrumb`, `Toolbar`, `Listing`, `FileModal`
components; Vitest suite (44/44); ADR `0001`.

### Build tooling deviation

**What happened:** Turbopack (Next 16 default) could not remap the core's NodeNext
`./x.js` specifiers to `./x.ts` source.

**Fix:** Switched to webpack (`next build --webpack`) with
`experimental.extensionAlias: { '.js': ['.ts', '.tsx', '.js', '.jsx'] }`. Core
imported **unmodified**. Pinned in `web/vercel.json`.

**Note:** The plan had flagged this as a risk, but the exact failure only surfaced at
build time.

### UI verification without a browser

Chrome was not installed; Playwright MCP failed at launch (`Chromium distribution
'chrome' is not found`). UI verified via server-rendered markup (`<title>` present)
+ full live API checks (seed tree, `find` = 2 results, error statuses 404/409/400).
Flagged plainly rather than claimed as a browser test.

### Test results

- Core: 178/178 passing. Web: 44/44 passing.
- `next build --webpack` succeeds; all 9 routes compiled.

---

## Session 5 — Hardening

**Goal:** Playwright E2E tests, unit test gaps, security review, code review + bug
fixes.

### Key prompts

1. **Part A — Playwright E2E** — install Playwright + Chromium; write 9 E2E tests
   covering navigate, mkdir, touch+write+read round-trip, mv, rm file, rmdir, find
   (2 results), duplicate-name error toast + optimistic revert, non-existent path.

2. **Part B — Unit test gaps** — mv collision data-loss guard, mv self-rename,
   find from empty dir, find from deeply nested cwd, ls insertion-order contract,
   1,000-node performance smoke, strict zod schema rejection, `touchSchema` coverage.

3. **Part C — Security review** — zod strict schemas, mv destination regex, path
   traversal, stack trace leaks, server-only boundary, ReDoS risk.

4. **Part D — Code review** — full diff self-review; fix `any` types, non-null
   assertions, unhandled promise rejections, missing error boundaries.

### E2E results

| # | Scenario | Result |
| - | -------- | ------ |
| 1 | Navigate into subdirectory via breadcrumb + listing double-click | ✅ pass |
| 2 | Create directory, verify in listing | ✅ pass |
| 3 | Create file, write content, read it back via modal | ✅ pass |
| 4 | Rename file (mv) — old name gone, new name present | ✅ pass |
| 5 | Delete file, verify gone | ✅ pass |
| 6 | Delete directory, verify gone | ✅ pass |
| 7 | Find `math.txt` under `/` — 2 results, clickable paths | ✅ pass |
| 8 | Duplicate name → error toast shown, listing count unchanged | ✅ pass |
| 9 | Navigate to non-existent path → handled gracefully | ✅ pass |

### Security review results

| Finding | Verdict |
| ------- | ------- |
| Zod schemas — unknown fields silently stripped | **Fixed**: added `.strict()` to all 6 schemas |
| `mv` destination path-separator injection | Clean — regex `/^[^/]+$/` blocks it |
| Path traversal (`/../../../`) | Clean — `PathResolver` clamps `..` at root |
| Stack traces in error responses | Clean — only `{code, message}` returned |
| `server-only` singleton reachable by client | Clean — enforced at build time |
| ReDoS in `find` | Clean — exact string equality, no regex |

### Three bugs fixed

**Bug 1 — `instanceof FileSystemError` fails across Next.js route boundaries**
- Symptom: duplicate `mkdir` returned 500 in browser; `curl` showed correct 409.
- Root cause: webpack dev mode bundles each route into its own module graph;
  `NameCollisionError instanceof FileSystemError` evaluated `false` cross-route.
- Fix: replaced `instanceof` check with structural duck-type guard `isFsError`
  (`'code' in err && code in STATUS_BY_CODE`). Module identity irrelevant; `code`
  string is the stable discriminant.

**Bug 2 — FileModal draft reset on every parent re-render**
- Symptom: save button stayed disabled after typing; textarea appeared empty.
- Root cause: `onClose={() => setOpenFile(null)}` was an inline arrow (new ref each
  render), causing `FileModal`'s load `useEffect` to re-fire on every optimistic
  state update, re-fetching content and calling `setDraft(r.content)`.
- Fix: `const closeFile = useCallback(() => setOpenFile(null), [])`.

**Bug 3 — Error banner cleared before user could see it**
- Symptom: E2E test 8 found the error banner not visible after a duplicate mkdir.
- Root cause: `mutate()` called `refresh()` after each mutation; `refresh()` called
  `setError(null)` on a successful `ls` — clearing the just-set error within the
  same React transition.
- Fix: added `clearError = false` param to `refresh()`; mutation reconcile calls pass
  the default `false`; path-change `useEffect` passes `true`.

### Final test counts

| Suite | Count | Status |
| ----- | ----- | ------ |
| Core unit (root) | 184 | ✅ all pass |
| Web unit | 51 | ✅ all pass |
| E2E Playwright | 9 | ✅ all pass |
| `tsc --noEmit` (core) | — | ✅ clean |
| `tsc --noEmit` (web) | — | ✅ clean |

---

## Reflections: AI Limitations Observed

The four specific deviations that required human intervention:

| # | Deviation | Session | Why it happened | Catch mechanism |
| - | --------- | ------- | --------------- | --------------- |
| 1 | `FileSystem`/`Session` collapsed into one stateful class | 2 (RED) | AI defaulted to the simpler single-class design despite explicit multi-class constraint in prompt and plan | Reviewed RED scaffold against `docs/PLAN.md §3` before approving GREEN phase |
| 2 | Recursive `find` DFS — stack overflow risk on deep trees | 2/3 | AI did not spontaneously flag the risk; implemented idiomatic recursion | Explicitly requested read-only risk analysis; issue surfaced immediately |
| 3 | `stack.pop()!` non-null assertion in DFS fix | 3 | AI defaulted to common JS idiom (`pop()!`) that conflicts with project's `noUncheckedIndexedAccess` + no-`!` rule | Checked generated diff against `CLAUDE.md` before approving; rejected and requested narrowing form |
| 4 | No Chromium installed; browser tests substituted | 4 | Environment dependency not verified before session scope included visual/browser verification | Playwright MCP failed at launch; flagged plainly; Chromium installed before E2E session |

### Broader patterns

- **Architecture defaults to the simple path.** The `FileSystem`/`Session` split
  required an explicit upfront decision *and* enforcement via review. Without
  `docs/PLAN.md` as a written anchor, the constraint would not have survived across
  sessions.
- **Project-local conventions are not memorized.** The `!` assertion and other
  `CLAUDE.md` rules were violated in generated diffs. Human review against project
  rules before approval is the reliable guard — not trusting the AI to self-enforce.
- **Cross-session continuity requires explicit persistence.** Engram memory +
  `docs/PLAN.md` were the only reliable bridges between sessions. Sessions with zero
  engram observations had to reconstruct context from git log and current file state.
- **AI is highly effective for bounded codegen tasks.** Given a precise contract
  (method signature, guard order, complexity, JSDoc requirements), the first-pass
  output was accurate and complete. The skill gap is architecture and convention
  enforcement, not implementation mechanics.
