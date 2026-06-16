# CLAUDE.md — In-Memory Filesystem

Conventions for this repository. These are binding for all code in `src/` and `tests/`.

## Language & Type Safety

- **TypeScript, strict everywhere.** `tsconfig.json` has `strict: true`,
  `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`.
- **No `any`.** Not in code, not in tests, not in casts. Use `unknown` + narrowing, generics,
  or precise unions. `Map.get` returns `T | undefined` — handle the `undefined`, never `!`.
- **No non-null assertions (`!`)** as a shortcut around the above. Narrow explicitly.

## Module & Export Style

- **Named exports only.** No default exports anywhere (keeps imports greppable and rename-safe).
- One primary concept per file; file name matches its concept (`file-system.ts` → `FileSystem`).
- The web layer consumes the `FileSystem` facade — never imports raw node internals.

## Errors

- **Error-as-class hierarchy.** A single base `FileSystemError extends Error`, with specific
  subclasses: `NotFoundError`, `NotADirectoryError`, `NotAFileError`, `NameCollisionError`,
  `InvalidNameError`, `RemoveRootError`.
- Each subclass sets `name` and a stable machine-readable `code`. Callers branch on the class
  / `code`, never on message text.
- Throw the most specific error. The web layer maps error classes → HTTP status codes in one
  place; do not scatter status logic.

## Documentation

- **Full JSDoc on every public API** (exported classes, methods, functions): purpose,
  `@param`, `@returns`, and `@throws` listing each error class it can raise.
- Comments explain *why*, not *what*. No restating the code.

## Testing

- **TDD.** Write the failing Vitest test first, then the implementation.
- Cover every happy path and every documented edge/error case (see `docs/PLAN.md` §4).
- Assert specific error classes: `expect(() => fn()).toThrow(NameCollisionError)`.
- `environment: 'node'` for core; deterministic — rely on `Map` insertion order, no time/random.

## Tooling

- ESLint flat config with type-aware `@typescript-eslint`; `any` is an error.
- Prettier for formatting only.
- Run `lint`, `typecheck`, and `test` green before claiming any task complete.

## Design

- Follow `docs/PLAN.md`: pure node tree + parent pointers + `Map` children; thin `Session`
  over a `FileSystem` facade. Keep structure, navigation state, and HTTP transport separate.
