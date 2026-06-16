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
  const parentPath = (resolver.isAbsolute(path) ? '/' : '') + parentSegments.join('/');
  const dir = fs.resolveDirectory(fs.root, parentPath === '' ? '.' : parentPath);
  return { dir, leaf };
}
