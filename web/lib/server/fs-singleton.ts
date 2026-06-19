import 'server-only';
import { FileSystem } from '@core/file-system';

/**
 * Hold the instance on `globalThis` rather than a module-scoped `let`. In Next.js
 * dev, route handlers can be bundled into separate module graphs and Fast Refresh
 * re-evaluates modules, so a module-scoped singleton yields a *different*, fresh
 * `FileSystem` per route — a file created via `/touch` then vanishes on `/write`.
 * A `globalThis` key is shared across every bundle and survives HMR.
 */
const GLOBAL_KEY = Symbol.for('material-security.fs-singleton');

type GlobalWithFs = typeof globalThis & { [GLOBAL_KEY]?: FileSystem };
const globalRef = globalThis as GlobalWithFs;

/**
 * The single, process-wide {@link FileSystem}. Lazily initialised on first call
 * with only the root directory '/' as the assessment requires. State is
 * in-memory only: it resets on restart and is not shared across server
 * instances (see docs/adr/0001).
 *
 * @returns The shared filesystem instance.
 */
export function getFileSystem(): FileSystem {
  let instance = globalRef[GLOBAL_KEY];
  if (instance === undefined) {
    instance = new FileSystem();
    globalRef[GLOBAL_KEY] = instance;
  }
  return instance;
}

/**
 * Replace the singleton with a fresh, empty instance (root directory only).
 *
 * Intended only for E2E test global setup (POST /api/fs/reset). Never call
 * from production paths — this discards all in-flight state.
 */
export function resetFileSystem(): void {
  globalRef[GLOBAL_KEY] = new FileSystem();
}
