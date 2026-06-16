import 'server-only';
import { FileSystem } from '@core/file-system';

/**
 * Hold the instance on `globalThis` rather than a module-scoped `let`. In Next.js
 * dev, route handlers can be bundled into separate module graphs and Fast Refresh
 * re-evaluates modules, so a module-scoped singleton yields a *different*, freshly
 * seeded `FileSystem` per route — a file created via `/touch` then vanishes on
 * `/write`. A `globalThis` key is shared across every bundle and survives HMR.
 */
const GLOBAL_KEY = Symbol.for('material-security.fs-singleton');

type GlobalWithFs = typeof globalThis & { [GLOBAL_KEY]?: FileSystem };
const globalRef = globalThis as GlobalWithFs;

/** Build the demo tree once. See the ADR for the singleton/persistence tradeoff. */
function seed(fs: FileSystem): void {
  const school = fs.makeDirectory(fs.root, 'school');
  const homework = fs.makeDirectory(school, 'homework');
  fs.createFile(homework, 'math.txt');
  fs.writeFile(homework, 'math.txt', '2 + 2 = 4\nShow your work.\n');
  fs.createFile(school, 'notes.txt');
  fs.writeFile(
    school,
    'notes.txt',
    'Remember: the mitochondria is the powerhouse of the cell.\n',
  );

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
  let instance = globalRef[GLOBAL_KEY];
  if (instance === undefined) {
    instance = new FileSystem();
    seed(instance);
    globalRef[GLOBAL_KEY] = instance;
  }
  return instance;
}

/**
 * Replace the singleton with a freshly-seeded instance.
 *
 * Intended only for E2E test global setup (POST /api/fs/reset). Never call
 * from production paths — this discards all in-flight state.
 */
export function resetFileSystem(): void {
  const fresh = new FileSystem();
  seed(fresh);
  globalRef[GLOBAL_KEY] = fresh;
}
