# In-Browser File Explorer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A stateless, path-based web file explorer over the Part-1 in-memory `FileSystem`, where the browser holds NO filesystem state and calls Route Handlers under `/api/fs`.

**Architecture:** Next.js 16 App Router app in `web/`. One server-side `FileSystem` singleton (the tree). Route Handlers resolve a `?path=`/body path against `root` each call via the existing `PathResolver`. One shared zod-validation + error-to-HTTP mapper layer (DRY). React 19 client uses `?path=` URL state, `useTransition`, `useOptimistic`.

**Tech Stack:** TypeScript (strict), Next.js 16.2.9, React 19.2.7, zod, Vitest, pnpm workspace.

---

## File Structure

**Part-1 core (additive only):**
- Modify: `src/fs/file-system.ts` — add `removeFile(dir, name)`.
- Test: `tests/fs/file-system.removeFile.test.ts`.

**Web app (`web/`):**
- `web/package.json`, `web/tsconfig.json`, `web/next.config.ts`, `web/vitest.config.ts`, `web/eslint.config.js`
- `web/lib/types.ts` — shared API request/response types + `Entry`.
- `web/lib/server/fs-singleton.ts` — the one shared `FileSystem`, seeded.
- `web/lib/server/path-ops.ts` — `parentAndLeaf(fs, path)`.
- `web/lib/server/error-response.ts` — `toResponse(err)` single mapper.
- `web/lib/server/validation.ts` — zod schemas per endpoint.
- `web/lib/server/handlers.ts` — pure handler logic shared by route files (testable without HTTP plumbing).
- `web/lib/api-client.ts` — typed fetch client + `FsApiError`.
- `web/app/api/fs/{ls,read,find,mkdir,touch,write,mv,rmdir,rm}/route.ts` — thin route wrappers.
- `web/app/page.tsx` + `web/app/components/*` — client UI.
- `web/app/globals.css`, `web/app/layout.tsx`.
- Tests under `web/tests/`.
- Root: `pnpm-workspace.yaml`, `docs/adr/0001-fs-explorer-boundary.md`, README update.

---

## Task 1: Core `removeFile` (Part-1, additive)

**Files:**
- Modify: `src/fs/file-system.ts`
- Test: `tests/fs/file-system.removeFile.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { FileSystem } from '../../src/fs/file-system.js';
import { IsADirectoryError, NotFoundError } from '../../src/fs/errors.js';

describe('FileSystem.removeFile', () => {
  it('removes an existing file from its directory', () => {
    const fs = new FileSystem();
    fs.createFile(fs.root, 'a.txt');
    fs.removeFile(fs.root, 'a.txt');
    expect(fs.list(fs.root)).not.toContain('a.txt');
  });

  it('throws NotFoundError when the file is missing', () => {
    const fs = new FileSystem();
    expect(() => fs.removeFile(fs.root, 'missing.txt')).toThrow(NotFoundError);
  });

  it('throws IsADirectoryError when the target is a directory', () => {
    const fs = new FileSystem();
    fs.makeDirectory(fs.root, 'dir');
    expect(() => fs.removeFile(fs.root, 'dir')).toThrow(IsADirectoryError);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run tests/fs/file-system.removeFile.test.ts`
Expected: FAIL — `fs.removeFile is not a function`.

- [ ] **Step 3: Write minimal implementation**

Add after `writeFile` in `src/fs/file-system.ts` (uses existing private `requireFile`):

```ts
  /**
   * Remove a file that is a direct child of `dir`.
   *
   * **Complexity:** O(1).
   *
   * @param dir  Parent directory.
   * @param name File name.
   * @throws {NotFoundError}     If no such child exists.
   * @throws {IsADirectoryError} If the child is a directory.
   */
  public removeFile(dir: DirectoryNode, name: string): void {
    this.requireFile(dir, name); // throws NotFoundError / IsADirectoryError
    dir.removeChild(name);
  }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run tests/fs/file-system.removeFile.test.ts && pnpm typecheck`
Expected: PASS, typecheck clean.

- [ ] **Step 5: Commit**

```bash
git add src/fs/file-system.ts tests/fs/file-system.removeFile.test.ts
git commit -m "feat(file-system): add removeFile for file deletion"
```

---

## Task 2: Scaffold `web/` workspace

**Files:**
- Create: `pnpm-workspace.yaml`, `web/package.json`, `web/tsconfig.json`, `web/next.config.ts`, `web/next-env.d.ts` (generated), `web/eslint.config.js`, `web/vitest.config.ts`, `web/app/layout.tsx`, `web/app/globals.css`

- [ ] **Step 1: Create pnpm workspace file**

`pnpm-workspace.yaml`:

```yaml
packages:
  - '.'
  - 'web'
```

- [ ] **Step 2: Create `web/package.json`**

```json
{
  "name": "web",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "next": "16.2.9",
    "react": "19.2.7",
    "react-dom": "19.2.7",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/node": "^24.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "typescript": "^6.0.0",
    "vitest": "^4.0.0"
  }
}
```

- [ ] **Step 3: Create `web/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "ES2022"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noEmit": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "skipLibCheck": true,
    "allowJs": false,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./*"], "@core/*": ["../src/fs/*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 4: Create `web/next.config.ts`**

The core lives outside `web/`; allow transpiling/importing it from the parent.

```ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Core FS modules live in ../src; let Next bundle them for server use.
  outputFileTracingRoot: __dirname + '/..',
};

export default nextConfig;
```

- [ ] **Step 5: Create `web/eslint.config.js`**

```js
import next from 'eslint-config-next';
export default [...next()];
```

If `eslint-config-next` is unavailable at install time, replace this file's body with `export default [];` — lint is delegated to `next lint` + `tsc`. Do not block on ESLint config here.

- [ ] **Step 6: Create `web/vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
```

- [ ] **Step 7: Create `web/app/layout.tsx`**

```tsx
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'File Explorer',
  description: 'In-browser explorer over an in-memory filesystem',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

- [ ] **Step 8: Create `web/app/globals.css`** (minimal reset; real styling in Task 12)

```css
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
```

- [ ] **Step 9: Install dependencies**

Run: `pnpm install`
Expected: installs Next/React/zod into `web/`. If `next@16.2.9` / `react@19.2.7` exact versions are unavailable, use the closest available `16.2.x` / `19.2.x` and note it.

- [ ] **Step 10: Verify the app boots**

Run: `pnpm --filter web exec next build` (or `pnpm --filter web dev` then curl `/`)
Expected: build succeeds (empty app is fine).

- [ ] **Step 11: Commit**

```bash
git add pnpm-workspace.yaml web/package.json web/tsconfig.json web/next.config.ts web/eslint.config.js web/vitest.config.ts web/app/layout.tsx web/app/globals.css pnpm-lock.yaml
git commit -m "chore(web): scaffold Next.js App Router workspace"
```

---

## Task 3: Shared types

**Files:**
- Create: `web/lib/types.ts`

- [ ] **Step 1: Create `web/lib/types.ts`**

```ts
import type { FileSystemErrorCode } from '@core/errors';

/** A single directory entry as reported by `ls`. */
export interface Entry {
  readonly name: string;
  readonly kind: 'file' | 'dir';
}

export interface LsResponse {
  readonly entries: Entry[];
}
export interface ReadResponse {
  readonly content: string;
}
export interface FindResponse {
  readonly matches: string[];
}
export interface OkResponse {
  readonly ok: true;
}

/** Error envelope returned by every endpoint on failure. */
export interface ApiErrorBody {
  readonly error: { readonly code: FileSystemErrorCode | 'VALIDATION' | 'INTERNAL'; readonly message: string };
}
```

- [ ] **Step 2: Typecheck**

Run: `pnpm --filter web typecheck`
Expected: PASS (import path `@core/errors` resolves via tsconfig `paths`).

- [ ] **Step 3: Commit**

```bash
git add web/lib/types.ts
git commit -m "feat(web): shared API types"
```

---

## Task 4: Error-to-HTTP mapper (TDD)

**Files:**
- Create: `web/lib/server/error-response.ts`
- Test: `web/tests/server/error-response.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import {
  InvalidPathError, IsADirectoryError, NameCollisionError, NotADirectoryError,
  NotFoundError, RemoveRootError, NotAChildError,
} from '@core/errors';
import { toResponse } from '../../lib/server/error-response.js';

async function read(res: Response) {
  return { status: res.status, body: (await res.json()) as { error: { code: string } } };
}

describe('toResponse', () => {
  it('maps NotFoundError -> 404', async () => {
    const r = await read(toResponse(new NotFoundError('x')));
    expect(r.status).toBe(404);
    expect(r.body.error.code).toBe('NOT_FOUND');
  });
  it('maps InvalidPathError -> 400', async () => {
    expect((await read(toResponse(new InvalidPathError('x')))).status).toBe(400);
  });
  it('maps NameCollisionError -> 409', async () => {
    expect((await read(toResponse(new NameCollisionError('x')))).status).toBe(409);
  });
  it('maps IsADirectoryError -> 409', async () => {
    expect((await read(toResponse(new IsADirectoryError('x')))).status).toBe(409);
  });
  it('maps NotADirectoryError -> 409', async () => {
    expect((await read(toResponse(new NotADirectoryError('x')))).status).toBe(409);
  });
  it('maps NotAChildError -> 409', async () => {
    expect((await read(toResponse(new NotAChildError('x')))).status).toBe(409);
  });
  it('maps RemoveRootError -> 409', async () => {
    expect((await read(toResponse(new RemoveRootError()))).status).toBe(409);
  });
  it('maps unknown error -> 500 INTERNAL', async () => {
    const r = await read(toResponse(new Error('boom')));
    expect(r.status).toBe(500);
    expect(r.body.error.code).toBe('INTERNAL');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/server/error-response.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`web/lib/server/error-response.ts`:

```ts
import { NextResponse } from 'next/server';
import { FileSystemError, type FileSystemErrorCode } from '@core/errors';

/** The single source of truth: FileSystem error code -> HTTP status. */
const STATUS_BY_CODE: Record<FileSystemErrorCode, number> = {
  NOT_FOUND: 404,
  INVALID_PATH: 400,
  NAME_COLLISION: 409,
  IS_A_DIRECTORY: 409,
  NOT_A_DIRECTORY: 409,
  NOT_A_CHILD: 409,
  REMOVE_ROOT: 409,
};

/**
 * Map any thrown value to a JSON error Response. The ONLY place HTTP status
 * logic for filesystem errors lives.
 *
 * @param err A caught value (expected: a {@link FileSystemError} subclass).
 * @returns `{ error: { code, message } }` with the mapped status; unknown -> 500.
 */
export function toResponse(err: unknown): NextResponse {
  if (err instanceof FileSystemError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message } },
      { status: STATUS_BY_CODE[err.code] },
    );
  }
  return NextResponse.json(
    { error: { code: 'INTERNAL', message: 'Internal server error' } },
    { status: 500 },
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/server/error-response.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add web/lib/server/error-response.ts web/tests/server/error-response.test.ts
git commit -m "feat(web): single FileSystemError -> HTTP mapper"
```

---

## Task 5: path-ops (TDD)

**Files:**
- Create: `web/lib/server/path-ops.ts`
- Test: `web/tests/server/path-ops.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { FileSystem } from '@core/file-system';
import { InvalidPathError } from '@core/errors';
import { parentAndLeaf } from '../../lib/server/path-ops.js';

describe('parentAndLeaf', () => {
  it('splits /a/b/c into parent dir /a/b and leaf c', () => {
    const fs = new FileSystem();
    fs.makeDirectory(fs.root, 'a');
    const a = fs.resolveDirectory(fs.root, '/a');
    fs.makeDirectory(a, 'b');
    const { dir, leaf } = parentAndLeaf(fs, '/a/b/c');
    expect(leaf).toBe('c');
    expect(fs.pathOf(dir)).toBe('/a/b');
  });

  it('splits /x into root + leaf x', () => {
    const fs = new FileSystem();
    const { dir, leaf } = parentAndLeaf(fs, '/x');
    expect(leaf).toBe('x');
    expect(fs.pathOf(dir)).toBe('/');
  });

  it('throws InvalidPathError for "/" (no leaf)', () => {
    const fs = new FileSystem();
    expect(() => parentAndLeaf(fs, '/')).toThrow(InvalidPathError);
  });

  it('resolves relative .. in the parent portion', () => {
    const fs = new FileSystem();
    fs.makeDirectory(fs.root, 'a');
    const { dir, leaf } = parentAndLeaf(fs, '/a/../target');
    expect(leaf).toBe('target');
    expect(fs.pathOf(dir)).toBe('/');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/server/path-ops.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`web/lib/server/path-ops.ts`:

```ts
import { FileSystem } from '@core/file-system';
import type { DirectoryNode } from '@core/nodes';
import { InvalidPathError } from '@core/errors';
import { PathResolver } from '@core/path';

const resolver = new PathResolver();

/** A resolved parent directory plus the final-segment leaf name. */
export interface ParentAndLeaf {
  readonly dir: DirectoryNode;
  readonly leaf: string;
}

/**
 * Split a path into its parent directory (resolved against the FS root) and its
 * final segment (the leaf to create/act on). Reuses {@link PathResolver.split}
 * and {@link FileSystem.resolveDirectory} — no new resolution logic.
 *
 * @param fs   The filesystem whose root anchors resolution.
 * @param path Absolute or relative path; the final segment is the leaf.
 * @returns The resolved parent directory and the leaf name.
 * @throws {InvalidPathError}   If the path has no final segment (e.g. `/`).
 * @throws {NotFoundError}      If the parent path does not exist.
 * @throws {NotADirectoryError} If a parent segment names a file.
 */
export function parentAndLeaf(fs: FileSystem, path: string): ParentAndLeaf {
  const segments = resolver.split(path);
  const leaf = segments.at(-1);
  if (leaf === undefined) throw new InvalidPathError(path);

  const parentSegments = segments.slice(0, -1);
  // Preserve absolute vs relative; parent of an absolute path is absolute.
  const parentPath =
    (resolver.isAbsolute(path) ? '/' : '') + parentSegments.join('/');
  const dir = fs.resolveDirectory(fs.root, parentPath === '' ? '.' : parentPath);
  return { dir, leaf };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/server/path-ops.test.ts`
Expected: PASS (4 tests).

Note: for `/a/../target`, segments are `['a','..','target']`, leaf `target`, parentPath `/a/..` which resolves to `/`. Correct.

- [ ] **Step 5: Commit**

```bash
git add web/lib/server/path-ops.ts web/tests/server/path-ops.test.ts
git commit -m "feat(web): parentAndLeaf path splitting via PathResolver reuse"
```

---

## Task 6: zod validation schemas (TDD)

**Files:**
- Create: `web/lib/server/validation.ts`
- Test: `web/tests/server/validation.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { mkdirSchema, writeSchema, mvSchema, pathQuerySchema, findQuerySchema } from '../../lib/server/validation.js';

describe('validation schemas', () => {
  it('mkdirSchema accepts {path}', () => {
    expect(mkdirSchema.safeParse({ path: '/a' }).success).toBe(true);
  });
  it('mkdirSchema rejects missing path', () => {
    expect(mkdirSchema.safeParse({}).success).toBe(false);
  });
  it('writeSchema requires path and content', () => {
    expect(writeSchema.safeParse({ path: '/a', content: 'hi' }).success).toBe(true);
    expect(writeSchema.safeParse({ path: '/a' }).success).toBe(false);
  });
  it('mvSchema accepts a plain destination name', () => {
    expect(mvSchema.safeParse({ path: '/a/x.txt', destination: 'y.txt' }).success).toBe(true);
  });
  it('mvSchema rejects a destination containing a slash', () => {
    expect(mvSchema.safeParse({ path: '/a/x.txt', destination: 'sub/y.txt' }).success).toBe(false);
  });
  it('mvSchema rejects an empty destination', () => {
    expect(mvSchema.safeParse({ path: '/a/x.txt', destination: '' }).success).toBe(false);
  });
  it('pathQuerySchema requires non-empty path', () => {
    expect(pathQuerySchema.safeParse({ path: '/a' }).success).toBe(true);
    expect(pathQuerySchema.safeParse({ path: '' }).success).toBe(false);
  });
  it('findQuerySchema requires path and name', () => {
    expect(findQuerySchema.safeParse({ path: '/', name: 'x' }).success).toBe(true);
    expect(findQuerySchema.safeParse({ path: '/' }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/server/validation.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`web/lib/server/validation.ts`:

```ts
import { z } from 'zod';

const path = z.string().min(1, 'path is required');

/** Query schema for endpoints that take only a `?path=`. */
export const pathQuerySchema = z.object({ path });

/** Query schema for `find`: a directory `path` and an exact `name`. */
export const findQuerySchema = z.object({ path, name: z.string().min(1, 'name is required') });

export const mkdirSchema = z.object({ path });
export const touchSchema = z.object({ path });
export const writeSchema = z.object({ path, content: z.string() });

/** `mv`: boundary regex rejects path separators before core sees it (defense in depth). */
export const mvSchema = z.object({
  path,
  destination: z
    .string()
    .min(1)
    .regex(/^[^/]+$/, 'destination must be a plain name with no path separators'),
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/server/validation.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add web/lib/server/validation.ts web/tests/server/validation.test.ts
git commit -m "feat(web): zod schemas incl. mv destination boundary regex"
```

---

## Task 7: FS singleton + seed (TDD)

**Files:**
- Create: `web/lib/server/fs-singleton.ts`
- Test: `web/tests/server/fs-singleton.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { getFileSystem } from '../../lib/server/fs-singleton.js';

describe('getFileSystem (seeded singleton)', () => {
  it('returns the same instance on repeated calls', () => {
    expect(getFileSystem()).toBe(getFileSystem());
  });
  it('seeds /school/homework with math.txt and /school/notes.txt', () => {
    const fs = getFileSystem();
    const school = fs.resolveDirectory(fs.root, '/school');
    expect(fs.list(school)).toEqual(expect.arrayContaining(['homework', 'notes.txt']));
    const hw = fs.resolveDirectory(fs.root, '/school/homework');
    expect(fs.readFile(hw, 'math.txt').length).toBeGreaterThan(0);
    expect(fs.readFile(school, 'notes.txt').length).toBeGreaterThan(0);
  });
  it('seeds /docs/math.txt so find("math.txt") returns 2 results', () => {
    const fs = getFileSystem();
    expect(fs.find(fs.root, 'math.txt')).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/server/fs-singleton.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`web/lib/server/fs-singleton.ts`:

```ts
import 'server-only';
import { FileSystem } from '@core/file-system';

let instance: FileSystem | undefined;

/** Build the demo tree once. See the ADR for the singleton/persistence tradeoff. */
function seed(fs: FileSystem): void {
  const school = fs.makeDirectory(fs.root, 'school');
  const homework = fs.makeDirectory(school, 'homework');
  fs.createFile(homework, 'math.txt');
  fs.writeFile(homework, 'math.txt', '2 + 2 = 4\nShow your work.\n');
  fs.createFile(school, 'notes.txt');
  fs.writeFile(school, 'notes.txt', 'Remember: the mitochondria is the powerhouse of the cell.\n');

  const docs = fs.makeDirectory(fs.root, 'docs');
  fs.createFile(docs, 'math.txt'); // same name as /school/homework/math.txt -> find returns 2
  fs.writeFile(docs, 'math.txt', 'Reference: order of operations (PEMDAS).\n');
}

/**
 * The single, process-wide {@link FileSystem}. Lazily seeded on first call and
 * shared by every request. State is in-memory only: it resets on restart and is
 * not shared across server instances (see docs/adr/0001).
 *
 * @returns The shared filesystem instance.
 */
export function getFileSystem(): FileSystem {
  if (instance === undefined) {
    instance = new FileSystem();
    seed(instance);
  }
  return instance;
}
```

- [ ] **Step 4: Run test to verify it passes**

The `server-only` import throws outside a server bundle and would break the Vitest (node) run. To keep the singleton testable, install `server-only` (`pnpm --filter web add server-only`) — its node stub is a no-op in plain node — OR, if it errors under Vitest, alias it in `web/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
  resolve: { alias: { 'server-only': new URL('./tests/stubs/server-only.ts', import.meta.url).pathname } },
});
```

And create `web/tests/stubs/server-only.ts` with `export {};`.

Run: `pnpm --filter web exec vitest run tests/server/fs-singleton.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add web/lib/server/fs-singleton.ts web/tests/server/fs-singleton.test.ts web/vitest.config.ts web/tests/stubs/server-only.ts
git commit -m "feat(web): seeded server-side FileSystem singleton"
```

---

## Task 8: Pure handler logic (TDD)

Handlers contain the request→core glue so route files stay one-liners and the logic is unit-testable without spinning up Next. Each handler takes plain inputs and returns a `NextResponse`.

**Files:**
- Create: `web/lib/server/handlers.ts`
- Test: `web/tests/server/handlers.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { getFileSystem } from '../../lib/server/fs-singleton.js';
import * as h from '../../lib/server/handlers.js';

async function body<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

// Each test uses a unique path so the shared singleton stays isolated across tests.
describe('handlers', () => {
  let n = 0;
  beforeEach(() => { n += 1; });

  it('ls returns entries with kind', async () => {
    const res = h.handleLs('/school');
    expect(res.status).toBe(200);
    const b = await body<{ entries: { name: string; kind: string }[] }>(res);
    expect(b.entries).toEqual(
      expect.arrayContaining([
        { name: 'homework', kind: 'dir' },
        { name: 'notes.txt', kind: 'file' },
      ]),
    );
  });

  it('ls on a missing path -> 404', async () => {
    expect(h.handleLs('/nope').status).toBe(404);
  });

  it('mkdir then ls shows the new dir', async () => {
    const name = `d${n}`;
    expect(h.handleMkdir(`/${name}`).status).toBe(200);
    const b = await body<{ entries: { name: string }[] }>(h.handleLs('/'));
    expect(b.entries.map((e) => e.name)).toContain(name);
  });

  it('mkdir collision -> 409', async () => {
    h.handleMkdir('/dup-dir');
    expect(h.handleMkdir('/dup-dir').status).toBe(409);
  });

  it('mkdir invalid name -> 400', async () => {
    // leaf "." is a reserved name -> InvalidPathError -> 400
    expect(h.handleMkdir('/foo/.').status).toBe(400);
  });

  it('touch + write + read round-trips content', async () => {
    const p = `/file${n}.txt`;
    expect(h.handleTouch(p).status).toBe(200);
    expect(h.handleWrite(p, 'hello').status).toBe(200);
    const b = await body<{ content: string }>(h.handleRead(p));
    expect(b.content).toBe('hello');
  });

  it('read on a directory -> 409', async () => {
    expect(h.handleRead('/school').status).toBe(409);
  });

  it('mv renames a file', async () => {
    const p = `/mv${n}.txt`;
    h.handleTouch(p);
    expect(h.handleMv(p, `renamed${n}.txt`).status).toBe(200);
    const b = await body<{ entries: { name: string }[] }>(h.handleLs('/'));
    expect(b.entries.map((e) => e.name)).toContain(`renamed${n}.txt`);
  });

  it('rmdir removes an empty dir; rmdir root -> 409', async () => {
    h.handleMkdir(`/rmd${n}`);
    expect(h.handleRmdir(`/rmd${n}`).status).toBe(200);
    expect(h.handleRmdir('/').status).toBe(409);
  });

  it('rm removes a file; rm on a dir -> 409', async () => {
    const p = `/rmf${n}.txt`;
    h.handleTouch(p);
    expect(h.handleRm(p).status).toBe(200);
    expect(h.handleRm('/school').status).toBe(409);
  });

  it('find returns 2 matches for math.txt from root', async () => {
    const b = await body<{ matches: string[] }>(h.handleFind('/', 'math.txt'));
    expect(b.matches).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/server/handlers.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`web/lib/server/handlers.ts`:

```ts
import { NextResponse } from 'next/server';
import type { DirectoryNode } from '@core/nodes';
import { getFileSystem } from './fs-singleton.js';
import { parentAndLeaf } from './path-ops.js';
import { toResponse } from './error-response.js';
import type { Entry } from '../types.js';

function entriesOf(dir: DirectoryNode): Entry[] {
  const fs = getFileSystem();
  return fs.list(dir).map((name) => {
    const child = dir.getChild(name);
    return { name, kind: child !== undefined && child.isDirectory() ? 'dir' : 'file' };
  });
}

/** GET /api/fs/ls — list a directory's children with kind. */
export function handleLs(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    const dir = fs.resolveDirectory(fs.root, path);
    return NextResponse.json({ entries: entriesOf(dir) });
  } catch (err) {
    return toResponse(err);
  }
}

/** GET /api/fs/read — read a file's content. */
export function handleRead(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    return NextResponse.json({ content: fs.readFile(dir, leaf) });
  } catch (err) {
    return toResponse(err);
  }
}

/** GET /api/fs/find — exact-name search in a subtree. */
export function handleFind(path: string, name: string): NextResponse {
  try {
    const fs = getFileSystem();
    const dir = fs.resolveDirectory(fs.root, path);
    return NextResponse.json({ matches: fs.find(dir, name) });
  } catch (err) {
    return toResponse(err);
  }
}

/** POST /api/fs/mkdir — create a directory at `path`. */
export function handleMkdir(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.makeDirectory(dir, leaf);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}

/** POST /api/fs/touch — create an empty file at `path`. */
export function handleTouch(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.createFile(dir, leaf);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}

/** POST /api/fs/write — replace a file's content. */
export function handleWrite(path: string, content: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.writeFile(dir, leaf, content);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}

/** POST /api/fs/mv — rename a file to a plain `destination` name in place. */
export function handleMv(path: string, destination: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.move(dir, leaf, destination);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}

/** DELETE /api/fs/rmdir — remove a directory at `path`. */
export function handleRmdir(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    if (path === '/') {
      // parentAndLeaf would throw InvalidPathError(400); root removal is 409.
      return toResponse(new (await import('@core/errors')).RemoveRootError());
    }
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.removeDirectory(dir, leaf);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}

/** DELETE /api/fs/rm — remove a file at `path`. */
export function handleRm(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.removeFile(dir, leaf);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}
```

Note on `handleRmdir`: a dynamic `import()` inside a sync function won't work. Replace the root guard with a static import. Use this corrected version of the rmdir handler (import `RemoveRootError` at the top of the file alongside the others):

```ts
import { RemoveRootError } from '@core/errors';

/** DELETE /api/fs/rmdir — remove a directory at `path`. */
export function handleRmdir(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    if (path === '/') return toResponse(new RemoveRootError());
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.removeDirectory(dir, leaf);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}
```

Implement only the corrected `handleRmdir` (static import). Do not include the dynamic-import version.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/server/handlers.test.ts`
Expected: PASS (all tests).

- [ ] **Step 5: Commit**

```bash
git add web/lib/server/handlers.ts web/tests/server/handlers.test.ts
git commit -m "feat(web): pure request->core handlers for every endpoint"
```

---

## Task 9: Route Handler wrappers

Thin route files parse/validate input and delegate to Task 8 handlers. zod failures -> 400 via a small helper.

**Files:**
- Create: `web/lib/server/validation-response.ts` (small helper)
- Create: `web/app/api/fs/{ls,read,find,mkdir,touch,write,mv,rmdir,rm}/route.ts`
- Test: `web/tests/server/routes.test.ts`

- [ ] **Step 1: Write the failing test (drives the validation-error path)**

```ts
import { describe, expect, it } from 'vitest';
import { POST as mkdir } from '../../app/api/fs/mkdir/route.js';
import { POST as mv } from '../../app/api/fs/mv/route.js';
import { GET as ls } from '../../app/api/fs/ls/route.js';

function jsonReq(url: string, bodyObj: unknown): Request {
  return new Request(url, { method: 'POST', body: JSON.stringify(bodyObj), headers: { 'content-type': 'application/json' } });
}

describe('route wrappers', () => {
  it('mkdir with missing path -> 400 VALIDATION', async () => {
    const res = await mkdir(jsonReq('http://x/api/fs/mkdir', {}));
    expect(res.status).toBe(400);
    const b = (await res.json()) as { error: { code: string } };
    expect(b.error.code).toBe('VALIDATION');
  });

  it('mv with slash in destination -> 400 VALIDATION', async () => {
    const res = await mv(jsonReq('http://x/api/fs/mv', { path: '/a.txt', destination: 'a/b' }));
    expect(res.status).toBe(400);
  });

  it('ls with no ?path -> 400 VALIDATION', async () => {
    const res = await ls(new Request('http://x/api/fs/ls'));
    expect(res.status).toBe(400);
  });

  it('ls with ?path=/school -> 200', async () => {
    const res = await ls(new Request('http://x/api/fs/ls?path=/school'));
    expect(res.status).toBe(200);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/server/routes.test.ts`
Expected: FAIL — route modules not found.

- [ ] **Step 3: Write the validation helper**

`web/lib/server/validation-response.ts`:

```ts
import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';

/** Render a zod failure as a 400 with the `VALIDATION` code. */
export function validationResponse(error: ZodError): NextResponse {
  return NextResponse.json(
    { error: { code: 'VALIDATION', message: error.issues[0]?.message ?? 'Invalid input' } },
    { status: 400 },
  );
}
```

- [ ] **Step 4: Write the route files**

`web/app/api/fs/ls/route.ts`:

```ts
import type { NextRequest } from 'next/server';
import { handleLs } from '../../../../lib/server/handlers.js';
import { pathQuerySchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export function GET(request: NextRequest) {
  const parsed = pathQuerySchema.safeParse({ path: request.nextUrl.searchParams.get('path') ?? undefined });
  if (!parsed.success) return validationResponse(parsed.error);
  return handleLs(parsed.data.path);
}
```

`web/app/api/fs/read/route.ts`:

```ts
import type { NextRequest } from 'next/server';
import { handleRead } from '../../../../lib/server/handlers.js';
import { pathQuerySchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export function GET(request: NextRequest) {
  const parsed = pathQuerySchema.safeParse({ path: request.nextUrl.searchParams.get('path') ?? undefined });
  if (!parsed.success) return validationResponse(parsed.error);
  return handleRead(parsed.data.path);
}
```

`web/app/api/fs/find/route.ts`:

```ts
import type { NextRequest } from 'next/server';
import { handleFind } from '../../../../lib/server/handlers.js';
import { findQuerySchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const parsed = findQuerySchema.safeParse({ path: sp.get('path') ?? undefined, name: sp.get('name') ?? undefined });
  if (!parsed.success) return validationResponse(parsed.error);
  return handleFind(parsed.data.path, parsed.data.name);
}
```

`web/app/api/fs/mkdir/route.ts`:

```ts
import { handleMkdir } from '../../../../lib/server/handlers.js';
import { mkdirSchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export async function POST(request: Request) {
  const parsed = mkdirSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleMkdir(parsed.data.path);
}
```

`web/app/api/fs/touch/route.ts`:

```ts
import { handleTouch } from '../../../../lib/server/handlers.js';
import { touchSchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export async function POST(request: Request) {
  const parsed = touchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleTouch(parsed.data.path);
}
```

`web/app/api/fs/write/route.ts`:

```ts
import { handleWrite } from '../../../../lib/server/handlers.js';
import { writeSchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export async function POST(request: Request) {
  const parsed = writeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleWrite(parsed.data.path, parsed.data.content);
}
```

`web/app/api/fs/mv/route.ts`:

```ts
import { handleMv } from '../../../../lib/server/handlers.js';
import { mvSchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export async function POST(request: Request) {
  const parsed = mvSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationResponse(parsed.error);
  return handleMv(parsed.data.path, parsed.data.destination);
}
```

`web/app/api/fs/rmdir/route.ts`:

```ts
import type { NextRequest } from 'next/server';
import { handleRmdir } from '../../../../lib/server/handlers.js';
import { pathQuerySchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export function DELETE(request: NextRequest) {
  const parsed = pathQuerySchema.safeParse({ path: request.nextUrl.searchParams.get('path') ?? undefined });
  if (!parsed.success) return validationResponse(parsed.error);
  return handleRmdir(parsed.data.path);
}
```

`web/app/api/fs/rm/route.ts`:

```ts
import type { NextRequest } from 'next/server';
import { handleRm } from '../../../../lib/server/handlers.js';
import { pathQuerySchema } from '../../../../lib/server/validation.js';
import { validationResponse } from '../../../../lib/server/validation-response.js';

export function DELETE(request: NextRequest) {
  const parsed = pathQuerySchema.safeParse({ path: request.nextUrl.searchParams.get('path') ?? undefined });
  if (!parsed.success) return validationResponse(parsed.error);
  return handleRm(parsed.data.path);
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/server/routes.test.ts && pnpm --filter web typecheck`
Expected: PASS (4 tests), typecheck clean.

- [ ] **Step 6: Commit**

```bash
git add web/lib/server/validation-response.ts web/app/api/fs web/tests/server/routes.test.ts
git commit -m "feat(web): Route Handlers under /api/fs with zod validation"
```

---

## Task 10: Typed API client (TDD)

**Files:**
- Create: `web/lib/api-client.ts`
- Test: `web/tests/api-client.test.ts`

- [ ] **Step 1: Write the failing test (mock fetch)**

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fsApi, FsApiError } from '../lib/api-client.js';

afterEach(() => vi.restoreAllMocks());

function mockFetch(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
  ));
}

describe('fsApi client', () => {
  it('ls returns typed entries', async () => {
    mockFetch(200, { entries: [{ name: 'a', kind: 'dir' }] });
    const out = await fsApi.ls('/');
    expect(out.entries[0]?.kind).toBe('dir');
  });

  it('throws FsApiError carrying code + status on non-2xx', async () => {
    mockFetch(409, { error: { code: 'NAME_COLLISION', message: 'x' } });
    await expect(fsApi.mkdir('/dup')).rejects.toMatchObject({ code: 'NAME_COLLISION', status: 409 });
    mockFetch(409, { error: { code: 'NAME_COLLISION', message: 'x' } });
    await expect(fsApi.mkdir('/dup')).rejects.toBeInstanceOf(FsApiError);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/api-client.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`web/lib/api-client.ts`:

```ts
import type { ApiErrorBody, Entry, FindResponse, LsResponse, OkResponse, ReadResponse } from './types.js';

/** Error thrown by the client on any non-2xx API response. Branch on `code`. */
export class FsApiError extends Error {
  public constructor(
    public readonly code: ApiErrorBody['error']['code'],
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'FsApiError';
  }
}

async function unwrap<T>(res: Response): Promise<T> {
  if (res.ok) return (await res.json()) as T;
  let code: ApiErrorBody['error']['code'] = 'INTERNAL';
  let message = res.statusText;
  try {
    const body = (await res.json()) as ApiErrorBody;
    code = body.error.code;
    message = body.error.message;
  } catch {
    // non-JSON error body; keep defaults
  }
  throw new FsApiError(code, res.status, message);
}

const json = { 'content-type': 'application/json' } as const;
const q = (params: Record<string, string>) => new URLSearchParams(params).toString();

/** Typed client for the `/api/fs` Route Handlers. One method per endpoint. */
export const fsApi = {
  ls: (path: string) => fetch(`/api/fs/ls?${q({ path })}`).then((r) => unwrap<LsResponse>(r)),
  read: (path: string) => fetch(`/api/fs/read?${q({ path })}`).then((r) => unwrap<ReadResponse>(r)),
  find: (path: string, name: string) =>
    fetch(`/api/fs/find?${q({ path, name })}`).then((r) => unwrap<FindResponse>(r)),
  mkdir: (path: string) =>
    fetch('/api/fs/mkdir', { method: 'POST', headers: json, body: JSON.stringify({ path }) }).then((r) => unwrap<OkResponse>(r)),
  touch: (path: string) =>
    fetch('/api/fs/touch', { method: 'POST', headers: json, body: JSON.stringify({ path }) }).then((r) => unwrap<OkResponse>(r)),
  write: (path: string, content: string) =>
    fetch('/api/fs/write', { method: 'POST', headers: json, body: JSON.stringify({ path, content }) }).then((r) => unwrap<OkResponse>(r)),
  mv: (path: string, destination: string) =>
    fetch('/api/fs/mv', { method: 'POST', headers: json, body: JSON.stringify({ path, destination }) }).then((r) => unwrap<OkResponse>(r)),
  rmdir: (path: string) =>
    fetch(`/api/fs/rmdir?${q({ path })}`, { method: 'DELETE' }).then((r) => unwrap<OkResponse>(r)),
  rm: (path: string) =>
    fetch(`/api/fs/rm?${q({ path })}`, { method: 'DELETE' }).then((r) => unwrap<OkResponse>(r)),
};

export type { Entry };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/api-client.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add web/lib/api-client.ts web/tests/api-client.test.ts
git commit -m "feat(web): typed fetch API client with FsApiError"
```

---

## Task 11: Path helpers for the breadcrumb (TDD)

Pure client-side helpers to derive breadcrumb segments and join paths. Kept separate + tested.

**Files:**
- Create: `web/lib/path-display.ts`
- Test: `web/tests/path-display.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { breadcrumbs, joinPath, parentOf } from '../lib/path-display.js';

describe('path-display', () => {
  it('breadcrumbs("/") -> [{name:"/",path:"/"}]', () => {
    expect(breadcrumbs('/')).toEqual([{ name: '/', path: '/' }]);
  });
  it('breadcrumbs("/school/homework") -> root + each segment', () => {
    expect(breadcrumbs('/school/homework')).toEqual([
      { name: '/', path: '/' },
      { name: 'school', path: '/school' },
      { name: 'homework', path: '/school/homework' },
    ]);
  });
  it('joinPath("/", "x") -> "/x"; joinPath("/a", "b") -> "/a/b"', () => {
    expect(joinPath('/', 'x')).toBe('/x');
    expect(joinPath('/a', 'b')).toBe('/a/b');
  });
  it('parentOf("/a/b") -> "/a"; parentOf("/a") -> "/"; parentOf("/") -> "/"', () => {
    expect(parentOf('/a/b')).toBe('/a');
    expect(parentOf('/a')).toBe('/');
    expect(parentOf('/')).toBe('/');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run tests/path-display.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`web/lib/path-display.ts`:

```ts
/** A breadcrumb item: a display name and the absolute path it navigates to. */
export interface Crumb {
  readonly name: string;
  readonly path: string;
}

/** Build root-anchored breadcrumbs for an absolute path. */
export function breadcrumbs(path: string): Crumb[] {
  const segments = path.split('/').filter((s) => s.length > 0);
  const crumbs: Crumb[] = [{ name: '/', path: '/' }];
  let acc = '';
  for (const seg of segments) {
    acc += `/${seg}`;
    crumbs.push({ name: seg, path: acc });
  }
  return crumbs;
}

/** Join a directory path and a child name into an absolute path. */
export function joinPath(dir: string, name: string): string {
  return dir === '/' ? `/${name}` : `${dir}/${name}`;
}

/** Absolute parent path; root's parent is root. */
export function parentOf(path: string): string {
  const segments = path.split('/').filter((s) => s.length > 0);
  segments.pop();
  return segments.length === 0 ? '/' : `/${segments.join('/')}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter web exec vitest run tests/path-display.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add web/lib/path-display.ts web/tests/path-display.test.ts
git commit -m "feat(web): client path-display helpers (breadcrumbs/join/parent)"
```

---

## Task 12: Client UI

Build the explorer with `frontend-design` + `ui-ux-pro-max` for the visual layer. This task is UI-heavy; it is verified by running the app (Task 13), not unit tests.

**Files:**
- Create: `web/app/page.tsx` (Suspense boundary wrapper — `useSearchParams` needs it)
- Create: `web/app/components/Explorer.tsx` (client component, the orchestrator)
- Create: `web/app/components/Breadcrumb.tsx`
- Create: `web/app/components/Listing.tsx`
- Create: `web/app/components/Toolbar.tsx`
- Create: `web/app/components/FileModal.tsx`
- Create: `web/app/components/FindBox.tsx`
- Modify: `web/app/globals.css`

- [ ] **Step 1: Invoke `frontend-design` and `ui-ux-pro-max` skills**

Use them to produce a clean, accessible, keyboard-navigable explorer. Constraints to honor:
- `app/page.tsx` wraps `<Explorer />` in `<Suspense>` (required because `Explorer` calls `useSearchParams`).
- `Explorer` is `'use client'`. Reads current path from `useSearchParams().get('path') ?? '/'`. Navigation updates the URL via `useRouter().push('/?path=' + encodeURIComponent(next))`. No FS tree stored client-side; on path change it calls `fsApi.ls(path)`.
- `useTransition` wraps navigation + every mutation (pending state).
- `useOptimistic` on the listing for create/delete (optimistic add/remove, reconcile on success, revert + show error on `FsApiError`).
- Breadcrumb uses `breadcrumbs(path)` from `lib/path-display`. Listing rows: dir → navigate (`joinPath`), file → open `FileModal`.
- Toolbar: New File (`fsApi.touch(joinPath(path,name))`), New Directory (`fsApi.mkdir(...)`).
- Row actions: Rename → prompt → `fsApi.mv(joinPath(path,name), newName)`; Delete → `entry.kind==='dir' ? fsApi.rmdir : fsApi.rm`.
- FileModal: on open `fsApi.read(filePath)` → editable `<textarea>` → Save `fsApi.write(filePath, content)`. Focus trap, Escape closes, focus restore.
- FindBox: name input → `fsApi.find(path, name)` → list of clickable absolute paths (clicking a result navigates to its parent and/or opens it).
- All async errors surface in an `aria-live="polite"` region; never swallow `FsApiError`.

- [ ] **Step 2: Typecheck + build**

Run: `pnpm --filter web typecheck && pnpm --filter web exec next build`
Expected: typecheck clean, build succeeds.

- [ ] **Step 3: Commit**

```bash
git add web/app
git commit -m "feat(web): accessible React 19 explorer UI (breadcrumb/listing/modal/find)"
```

---

## Task 13: Run, verify seeded tree, ADR + README

**Files:**
- Create: `docs/adr/0001-fs-explorer-boundary.md`
- Modify: `README.md` (create if absent)

- [ ] **Step 1: Start the dev server**

Run: `pnpm --filter web dev` (background)
Then: `curl -s 'http://localhost:3000/api/fs/ls?path=/' | jq` and `curl -s 'http://localhost:3000/api/fs/find?path=/&name=math.txt' | jq`
Expected: root lists `school` + `docs`; find returns 2 matches. Load `http://localhost:3000` in a browser and confirm the seeded tree is visible and navigable (school → homework → math.txt opens with content).

- [ ] **Step 2: Write the ADR**

`docs/adr/0001-fs-explorer-boundary.md`:

```markdown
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
  `PathResolver` — reused, not duplicated.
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
  names; `mv` destinations are additionally validated by a boundary zod regex.
```

- [ ] **Step 3: Add README section**

Append to `README.md` (create with a title if it doesn't exist):

```markdown
## Part 2 — In-Browser File Explorer (`web/`)

A Next.js App Router app over the Part-1 in-memory filesystem. The browser holds
**no** filesystem state; it calls Route Handlers under `/api/fs` that wrap a
single server-side `FileSystem` singleton.

### Run

```bash
pnpm install
pnpm --filter web dev   # http://localhost:3000
```

### Architecture

- **Stateless, path-based API.** Every request carries a path; the server resolves
  it against the shared FS root via the Part-1 `PathResolver`. No per-client
  session. See `docs/adr/0001-fs-explorer-boundary.md`.
- **One error mapper.** `web/lib/server/error-response.ts` maps every
  `FileSystemError` code to an HTTP status in one place (404/409/400).
- **Typed client.** `web/lib/api-client.ts` — one method per endpoint, throws
  `FsApiError` carrying `code` + `status`.

### Singleton / persistence tradeoff

The filesystem lives in process memory (one singleton). It **resets on restart**
and is **not** shared across multiple server instances / serverless cold starts —
fine for a single-process demo. For production, back the singleton with a durable
store behind the same `FileSystem` facade; call sites do not change.
```

- [ ] **Step 4: Commit**

```bash
git add docs/adr/0001-fs-explorer-boundary.md README.md
git commit -m "docs: ADR + README for stateless explorer boundary"
```

---

## Task 14: Full green + deploy-readiness

- [ ] **Step 1: Run the whole suite (both packages)**

Run: `pnpm vitest run` (root, Part-1) and `pnpm --filter web exec vitest run` (web)
Expected: all green.

- [ ] **Step 2: Typecheck both**

Run: `pnpm typecheck && pnpm --filter web typecheck`
Expected: clean.

- [ ] **Step 3: Production build**

Run: `pnpm --filter web exec next build`
Expected: build succeeds; no "useSearchParams must be wrapped in Suspense" error (Task 12 Step 1 handles it).

- [ ] **Step 4: Vercel deploy-readiness**

Invoke the `vercel:verification` skill (or `vercel:nextjs`) to confirm: server-only singleton not bundled to client, no node-only APIs in client components, build output valid. Document the in-memory caveat (already in README).

- [ ] **Step 5: Final commit (if any fixes)**

```bash
git add -A
git commit -m "chore: full green + deploy-readiness for file explorer"
```

---

## Self-Review

**Spec coverage:**
- Stateless path-based API → Tasks 5, 8, 9 ✓
- Single server singleton + documented tradeoff → Tasks 7, 13 (ADR+README) ✓
- Route Handlers GET ls/read/find, POST mkdir/touch/write/mv, DELETE rmdir + rm → Task 9 ✓
- zod validation incl. mv regex → Tasks 6, 9 ✓
- One error mapper 404/409/400 → Task 4 ✓
- PathResolver reuse for `..`/absolute → Task 5 ✓
- React client: breadcrumb/ls/create/delete/rename/open-edit/find → Task 12 ✓
- React 19 useTransition/useOptimistic → Task 12 ✓
- `?path=` URL state via useSearchParams/useRouter → Task 12 ✓
- Seed tree (dup math.txt → find=2) → Task 7 ✓
- Typed API client → Task 10 ✓
- ADR 0001 → Task 13 ✓
- removeFile for file delete → Task 1 ✓

**Placeholder scan:** No TBD/TODO. Task 12 is UI built via skills with explicit constraints (acceptable — verified by running). Every code step shows full code.

**Type consistency:** `Entry.kind` `'file'|'dir'` consistent across types.ts, handlers, client. `FsApiError(code,status,message)` order matches its test. `parentAndLeaf` returns `{dir,leaf}` everywhere. Handler names (`handleLs`…`handleRm`) match route imports and tests.
