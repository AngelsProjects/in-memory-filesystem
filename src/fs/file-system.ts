/**
 * Structural core of the in-memory filesystem.
 *
 * `FileSystem` owns the node tree (its `root`) and exposes **stateless**,
 * explicit-target operations: every mutating or reading method is told which
 * directory to act in. It holds **no current-working-directory** — navigation
 * state lives in {@link Session}. This separation is deliberate: one shared
 * server-side `FileSystem` (the tree) can back many independent {@link Session}s,
 * each with its own cwd, which is exactly what the In-Browser File Explorer
 * extension needs.
 *
 * Time and path resolution are injected ({@link Clock}, {@link PathResolver}) so
 * the core stays deterministic and the path semantics stay swappable
 * (Dependency Inversion).
 *
 * ### Notation for complexity annotations
 * - `d` — depth of the target directory
 * - `k` — number of children in the directory touched
 * - `n` — number of nodes in the subtree searched
 *
 * @module
 */

import { SystemClock, type Clock } from './clock.js';
import {
  InvalidPathError,
  IsADirectoryError,
  NameCollisionError,
  NotADirectoryError,
  NotFoundError,
  RemoveRootError,
} from './errors.js';
import { DirectoryNode, FileNode, type FileSystemNode } from './nodes.js';
import { PathResolver } from './path.js';

/**
 * Optional dependencies for {@link FileSystem}. Defaults wire the production
 * {@link SystemClock} and a fresh {@link PathResolver}.
 */
export interface FileSystemDeps {
  /** Time source for node timestamps. Defaults to {@link SystemClock}. */
  readonly clock?: Clock;
  /** Path resolver. Defaults to a new {@link PathResolver}. */
  readonly pathResolver?: PathResolver;
}

/**
 * Stateless, structural filesystem: the node tree plus operations that act on an
 * explicitly supplied directory. Construct once and share across sessions.
 */
export class FileSystem {
  private readonly rootDir: DirectoryNode;
  private readonly clock: Clock;
  private readonly paths: PathResolver;

  /**
   * @param deps Optional injected {@link Clock}/{@link PathResolver}.
   */
  public constructor(deps: FileSystemDeps = {}) {
    this.clock = deps.clock ?? new SystemClock();
    this.paths = deps.pathResolver ?? new PathResolver();
    this.rootDir = new DirectoryNode('/', null, this.clock);
  }

  /**
   * The filesystem root `/`. Stable for the lifetime of the instance.
   *
   * **Complexity:** O(1).
   *
   * @returns The root {@link DirectoryNode}.
   */
  public get root(): DirectoryNode {
    return this.rootDir;
  }

  /**
   * Absolute path of any node, by walking parent pointers to the root.
   *
   * **Complexity:** O(d).
   *
   * @param node Any node in this tree.
   * @returns `/` at root, else `/a/b/c` (no trailing slash).
   */
  public pathOf(node: FileSystemNode): string {
    return this.paths.absolutePathOf(node);
  }

  /**
   * Resolve a path to a directory, for navigation. Honours `.`/`..`, absolute
   * (`/a/b`) and relative paths.
   *
   * **Complexity:** O(length of path segments).
   *
   * @param from Directory to resolve relative paths against.
   * @param path Target path (`.`, `..`, `/`, child name, or multi-segment).
   * @returns The resolved {@link DirectoryNode}.
   * @throws {NotFoundError}      If a segment names a missing entry.
   * @throws {NotADirectoryError} If any segment (including the final) names a file.
   */
  public resolveDirectory(from: DirectoryNode, path: string): DirectoryNode {
    const node = this.paths.resolve(path, from, this.rootDir);
    if (node === undefined) {
      throw new NotFoundError(path);
    }
    if (!node.isDirectory()) {
      throw new NotADirectoryError(node.name);
    }
    return node;
  }

  /**
   * Names of a directory's children, in insertion order.
   *
   * **Complexity:** O(k).
   *
   * @param dir Directory to list.
   * @returns Child names; `[]` when empty.
   */
  public list(dir: DirectoryNode): string[] {
    return dir.childNames();
  }

  /**
   * Create a subdirectory.
   *
   * **Complexity:** O(1) — name validation + collision check + `Map` insert.
   *
   * @param dir  Parent directory.
   * @param name New directory name.
   * @returns The created {@link DirectoryNode}.
   * @throws {InvalidPathError}   If `name` is empty, contains `/`, or is `.`/`..`.
   * @throws {NameCollisionError} If a child of that name already exists.
   */
  public makeDirectory(dir: DirectoryNode, name: string): DirectoryNode {
    this.assertValidName(name);
    const node = new DirectoryNode(name, null, this.clock);
    dir.addChild(node); // throws NameCollisionError on duplicate
    return node;
  }

  /**
   * Remove a subdirectory (recursively — the node owns its subtree).
   *
   * **Complexity:** O(1) — lookup + delete; subtree dropped by GC.
   *
   * @param dir  Parent directory.
   * @param name Child directory name.
   * @throws {RemoveRootError}    If `name` is `/` (root cannot be removed).
   * @throws {NotFoundError}      If no such child exists.
   * @throws {NotADirectoryError} If the child is a file.
   */
  public removeDirectory(dir: DirectoryNode, name: string): void {
    // Explicit root guard — root has no parent to be removed from.
    if (name === '/') throw new RemoveRootError();

    const child = dir.getChild(name);
    if (child === undefined) throw new NotFoundError(name);
    if (!child.isDirectory()) throw new NotADirectoryError(name);

    dir.removeChild(name);
  }

  /**
   * Create a new empty file.
   *
   * **Complexity:** O(1).
   *
   * @param dir  Parent directory.
   * @param name New file name.
   * @returns The created {@link FileNode}.
   * @throws {InvalidPathError}   If `name` is empty, contains `/`, or is `.`/`..`.
   * @throws {NameCollisionError} If a child of that name already exists.
   */
  public createFile(dir: DirectoryNode, name: string): FileNode {
    this.assertValidName(name);
    const node = new FileNode(name, null, this.clock);
    dir.addChild(node);
    return node;
  }

  /**
   * Replace the contents of an existing file.
   *
   * **Complexity:** O(1) lookup; O(m) to store content of length `m`.
   *
   * @param dir     Parent directory.
   * @param name    File name.
   * @param content New content.
   * @throws {NotFoundError}     If no such child exists.
   * @throws {IsADirectoryError} If the child is a directory.
   */
  public writeFile(dir: DirectoryNode, name: string, content: string): void {
    const file = this.requireFile(dir, name);
    file.write(content);
  }

  /**
   * Read the contents of a file.
   *
   * **Complexity:** O(1).
   *
   * @param dir  Parent directory.
   * @param name File name.
   * @returns The file's content.
   * @throws {NotFoundError}     If no such child exists.
   * @throws {IsADirectoryError} If the child is a directory.
   */
  public readFile(dir: DirectoryNode, name: string): string {
    return this.requireFile(dir, name).read();
  }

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

  /**
   * Rename/move a file within the same directory.
   *
   * **Complexity:** O(1).
   *
   * @param dir         Parent directory.
   * @param source      Existing file name.
   * @param destination New file name.
   * @throws {NotFoundError}      If `source` does not exist.
   * @throws {IsADirectoryError}  If `source` is a directory (files only, per scope).
   * @throws {InvalidPathError}   If `destination` is empty, contains `/`, or is `.`/`..`.
   * @throws {NameCollisionError} If `destination` already exists.
   */
  public move(dir: DirectoryNode, source: string, destination: string): void {
    const file = this.requireFile(dir, source); // throws NotFoundError / IsADirectoryError
    this.assertValidName(destination);          // throws InvalidPathError

    // Guard collision BEFORE removing source: addChild on failure would leave the
    // tree with neither old nor new entry. NameCollisionError is imported at top.
    if (dir.getChild(destination) !== undefined) {
      throw new NameCollisionError(destination);
    }

    dir.removeChild(source);
    // Cannot mutate `name` (readonly), so replace with a new FileNode copying content.
    const renamed = new FileNode(destination, null, this.clock, file.read());
    dir.addChild(renamed);
  }

  /**
   * Find every node in a directory's subtree whose name matches exactly, each
   * with its absolute path.
   *
   * **Complexity:** O(n) — DFS pre-order over the subtree, every node visited once.
   *
   * @param dir  Root of the search.
   * @param name Exact name to match.
   * @returns Absolute paths of all matches (DFS pre-order); `[]` if none.
   */
  public find(dir: DirectoryNode, name: string): string[] {
    const results: string[] = [];
    this.dfs(dir, name, results);
    return results;
  }

  // ── Private helpers ──────────────────────────────────────────────────────────

  /** Throw {@link InvalidPathError} if `name` cannot be used as a child name. */
  private assertValidName(name: string): void {
    if (!this.paths.isValidName(name)) throw new InvalidPathError(name);
  }

  /**
   * Resolve a child by name, assert it is a file.
   * @throws {NotFoundError}     If no such child.
   * @throws {IsADirectoryError} If the child is a directory.
   */
  private requireFile(dir: DirectoryNode, name: string): FileNode {
    const child = dir.getChild(name);
    if (child === undefined) throw new NotFoundError(name);
    if (!child.isFile()) throw new IsADirectoryError(name);
    return child;
  }

  /** Iterative DFS via explicit stack — avoids call-stack overflow on deep trees. */
  private dfs(start: DirectoryNode, name: string, acc: string[]): void {
    const stack: DirectoryNode[] = [start];
    while (stack.length > 0) {
      const dir = stack.pop();
      if (dir === undefined) continue;
      for (const childName of dir.childNames()) {
        const child = dir.getChild(childName);
        if (child === undefined) continue;
        if (child.name === name) acc.push(this.paths.absolutePathOf(child));
        if (child.isDirectory()) stack.push(child);
      }
    }
  }
}
