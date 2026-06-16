# Session 2 — Core Design & TDD Scaffolding

## Prompts I gave you

1. **Build the core in-memory filesystem (RED phase).** Instructed to read `docs/PLAN.md` and
   `CLAUDE.md`, scaffold the entire TypeScript source tree (nodes, errors, clock, PathResolver,
   FileSystem facade), and write a comprehensive failing Vitest suite covering all acceptance
   criteria and the exact spec example sequence. Explicitly banned implementing method bodies —
   skeletons only, all throwing `"not implemented"`. Required TDD skill, context7 for Vitest
   config verification, and a commit via `commit-commands`.

2. **Architecture correction — split FileSystem from Session.** Caught that the skeleton had
   placed `cwd` and the shell API on `FileSystem`, collapsing it into the rejected
   "single stateful class" design. Issued a refactor prompt: `FileSystem` must be stateless
   (explicit-target methods, no cwd); a new thin `Session` class must own `cwd` and delegate
   to `FileSystem`. Required updating `docs/PLAN.md` to match, splitting the test suite
   accordingly, re-confirming RED state with zero false positives, and committing the refactor.

3. **GREEN phase — implement all method bodies.** Instructed to run the TDD loop (implement →
   run tests → commit) one milestone at a time: nodes, PathResolver, FileSystem, Session.
   Required honouring the complexity annotations, no `any`/`!`, Map-based O(1) lookups,
   parent-pointer `pwd`, security review of path traversal and prototype-pollution risks,
   and a commit at each green milestone.

4. **Part A — read-only verification of `read` immutability and `find` recursion safety.**
   Requested analysis only, no code changes, with a proposed diff for the recursion issue
   pending approval.

5. **Apply DFS fix and coach hand-written `mv`.** Approved the explicit-stack DFS fix
   (narrowing form, no `!`), confirmed 174/174 still green, committed it, then requested a
   coaching brief (contract + skeleton + checklist) so the `mv` body could be hand-written.
   Explicitly instructed not to rewrite `mv`.

6. **Export session transcript.** Requested this file with exact structure: prompts,
   decisions, files produced, deviations, test results, AI limitations, tools used.

---

## Key decisions made

- **Node hierarchy**: abstract `FileSystemNode` (name, parent, createdAt/updatedAt via
  injected `Clock`) → `FileNode` (content: string) and `DirectoryNode` (children:
  `Map<string, FileSystemNode>`).
- **Interface segregation seam**: `Readable` / `Writable` / `Traversable` split so future
  node kinds (symlinks, permissioned nodes) opt in to exactly what they support — no class
  forced to implement a capability it doesn't have.
- **`Map` over plain object for children**: O(1) average lookup/insert/delete with insertion-
  order preservation AND prototype-pollution safety (`__proto__`/`constructor` are safe keys
  in a `Map`, not in `{}`). Called out in a comment in `nodes.ts`.
- **PathResolver as pure injectable class**: stateless, no I/O, receives tree nodes as
  arguments. Can be swapped or extended without touching node classes (Dependency Inversion).
  Also the correct defence for path-traversal attacks: `isValidName` rejects empty, `.`,
  `..`, and embedded `/`.
- **FileSystem stateless, Session stateful**: `FileSystem` owns the tree and explicit-target
  ops; `Session` owns `cwd` and the shell API, delegating to `FileSystem`. One shared
  `FileSystem` → many independent `Session`s (foundation for the File Explorer extension).
- **Error set**: `FileSystemError` abstract base → `NotFoundError`, `NotADirectoryError`,
  `IsADirectoryError`, `NameCollisionError`, `InvalidPathError`, `NotAChildError` (user-
  specified names). `RemoveRootError` added by the assistant to satisfy the `rmdir /`
  edge case required by `docs/PLAN.md §4`.
- **DFS iterative, not recursive**: `find` uses an explicit `DirectoryNode[]` stack to avoid
  call-stack overflow on deep trees. Narrowing form (`const dir = stack.pop(); if (dir ===
  undefined) continue;`) used to satisfy the no-`!` CLAUDE.md rule.
- **`mv` collision guard ordering**: collision check fires before `removeChild` so a failed
  rename never leaves the tree with the source entry missing and no destination entry.

---

## What you produced

- `src/fs/errors.ts` — `FileSystemError` base class + 7 typed subclasses, each with a
  stable machine-readable `code` string.
- `src/fs/clock.ts` — `Clock` interface and `SystemClock` production implementation;
  injectable time source for deterministic tests.
- `src/fs/nodes.ts` — `FileSystemNode` abstract base, `FileNode` (Readable+Writable),
  `DirectoryNode` (Traversable, Map-backed children); narrow `Named`/`Timestamped`/
  `Readable`/`Writable`/`Traversable` interfaces with extension-seam documentation.
- `src/fs/path.ts` — `PathResolver`: `isValidName`, `split`, `isAbsolute`, `absolutePathOf`,
  `resolve`; path-traversal and prototype-pollution safety documented.
- `src/fs/file-system.ts` — Stateless `FileSystem` facade: `root` getter, `pathOf`,
  `resolveDirectory`, `list`, `makeDirectory`, `removeDirectory`, `createFile`, `writeFile`,
  `readFile`, `move`, `find`; iterative DFS; full complexity-annotated JSDoc.
- `src/fs/session.ts` — Thin `Session` wrapper: holds `cwd`, exposes shell API
  (`cd`/`pwd`/`ls`/`mkdir`/`rmdir`/`touch`/`write`/`read`/`mv`/`find`), delegates entirely
  to injected `FileSystem`.
- `tests/support/fixed-clock.ts` — Deterministic `FixedClock` for tests: starts at a
  fixed epoch, advances by a fixed step per call.
- `tests/unit/errors.test.ts` — Error hierarchy tests (29 tests; fully green from the start).
- `tests/unit/nodes.test.ts` — `FileNode` and `DirectoryNode` structural tests (14 tests).
- `tests/unit/path.test.ts` — `PathResolver` unit tests (25 tests).
- `tests/unit/file-system.test.ts` — Stateless `FileSystem` structural tests (51 tests).
- `tests/unit/session.test.ts` — Shell-API `Session` tests including the exact spec sequence
  and "two sessions, shared tree, independent cwd" test (55 tests).
- `package.json`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.js`, `.prettierrc`,
  `.gitignore` — full TypeScript 6 / Vitest 4 / ESLint 9 flat-config tooling scaffold.
- `docs/PLAN.md` — §3 SRP paragraph updated to match the final FileSystem/Session split.

---

## Deviations / corrections

**What was done wrong:** In the initial RED-phase scaffold, `cwd` and the full shell API
(`cd`, `pwd`, `ls`, `mkdir`, etc.) were placed on `FileSystem` directly. This collapsed the
design into the "single stateful FileSystem class" option that had been explicitly rejected
during the planning session and locked in the engram memory observation:

> *"ARCHITECTURE: Pure node tree + thin Session wrapper (NOT a single stateful FileSystem
> class)."*

**How it was caught:** The user reviewed the produced skeleton against their locked design
decision before any GREEN work began, caught the violation, and issued a correction prompt.

**How it was fixed:** A dedicated refactor commit (`a40fe3c`) was made before any method
bodies were implemented:
- `FileSystem` was rewritten to be fully stateless — all methods take an explicit
  `DirectoryNode` argument; `cwd` was removed entirely.
- `Session` was created as a new class holding `cwd`, exposing the shell API, and
  delegating all structural work to the injected `FileSystem`.
- `docs/PLAN.md §3` was updated to document the split explicitly.
- The test suite was split: navigation/cwd tests → `session.test.ts`; structural tests →
  `file-system.test.ts`. A new test ("two sessions share one FileSystem, separate cwd")
  was added to `session.test.ts` to exercise the architectural intent.
- RED state was re-confirmed: 145 failing / 29 passing, zero false positives.

**Root cause:** The AI defaulted to the simpler single-class design despite the explicit
multi-class instruction. The planning session's decision was stored in external memory
(engram) and in `docs/PLAN.md`, but the prompt for the scaffold described the facade methods
by name without re-stating the stateless constraint forcefully enough to override the default.

---

## Test results at end of session

**After RED-phase scaffold (commit `5f195ef`):**
- 93 failed / 29 passed (122 total)
- 29 passing = error hierarchy (fully implemented by design)
- 93 failing = all behavior stubs throwing `"not implemented"`

**After architecture refactor (commit `a40fe3c`, pre-GREEN):**
- 145 failed / 29 passed (174 total)
- Test count increased because `session.test.ts` was added (55 tests) and
  `file-system.test.ts` was rewritten for the stateless API (51 tests)
- Zero false positives confirmed

**After full GREEN implementation + DFS fix (final state):**
- 174 passed / 0 failed (174 total)
- `tsc --noEmit` clean

---

## AI limitations observed

- **Defaulted to simpler single-class design despite explicit instruction.** The locked
  design decision ("NOT a single stateful FileSystem class") was available in both the
  prompt context and the `docs/PLAN.md` file, but the AI still placed `cwd` on `FileSystem`.
  Required a correction prompt to catch and fix before GREEN work began.

- **Left dead code in a committed method body.** During the initial `move` implementation,
  a commented-out collision pre-check block was committed before being caught and cleaned up
  in the same session. Typecheck and tests passed despite the dead code — a style/review
  lapse rather than a correctness failure.

- **Did not spontaneously flag the recursion risk.** The recursive `dfs` was implemented
  without a comment acknowledging the call-stack overflow risk on deep trees. The risk was
  only surfaced when the user explicitly requested a read-only analysis in Part A.

---

## Tools / plugins used

- **`superpowers:test-driven-development`** — Loaded before GREEN phase to enforce the
  red-green-refactor discipline; confirmed tests were written before bodies and that each
  milestone was verified with a test run before committing.
- **`commit-commands:commit`** — Invoked for each milestone commit; fell back to direct
  `git commit` for the initial commit (no HEAD yet in a fresh repo).
- **`context7` (`mcp__plugin_context7_context7__query-docs`)** — Queried at session start
  to verify current Vitest 4 config patterns (`defineConfig`, `environment: 'node'`,
  `provider: 'v8'`, coverage thresholds).
- **`engram` memory** — Prior session's locked design decisions were surfaced at session
  start via the `SessionStart` hook, including the "pure node tree + thin Session wrapper"
  architecture constraint.
- **`TodoWrite`** — Used throughout to track milestone progress (scaffold → errors → nodes
  → path → FileSystem → Session → verify → commit).
