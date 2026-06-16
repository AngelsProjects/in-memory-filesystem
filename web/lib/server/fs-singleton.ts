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
  if (instance === undefined) {
    instance = new FileSystem();
    seed(instance);
  }
  return instance;
}
