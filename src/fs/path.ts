/**
 * Pure path utilities, isolated from node logic.
 *
 * Why a separate, injectable class: absolute (`/a/b`), relative, and `..`/`.`
 * resolution are a distinct concern from the tree structure. Keeping
 * {@link PathResolver} pure and injectable lets the facade gain richer path
 * semantics (and lets the web breadcrumb reuse them) without modifying node
 * classes — Dependency Inversion + Single Responsibility.
 *
 * A {@link PathResolver} holds no state and performs no I/O: it transforms
 * strings and walks a supplied tree. This makes it trivially testable in
 * isolation.
 *
 * @module
 */

import type { DirectoryNode, FileSystemNode } from './nodes.js';

/** Reserved path segments with special navigation meaning. */
export const CURRENT_DIR = '.' as const;
/** Reserved path segment meaning "parent directory". */
export const PARENT_DIR = '..' as const;
/** Path separator. */
export const SEPARATOR = '/' as const;

/**
 * Stateless resolver for path strings against the node tree.
 */
export class PathResolver {
  /**
   * Validate a single path *segment* (a plain entry name).
   *
   * A valid name is non-empty, contains no `/`, and is neither `.` nor `..`.
   *
   * @param name Candidate name.
   * @returns `true` if usable as a child name.
   */
  public isValidName(_name: string): boolean {
    throw new Error('not implemented');
  }

  /**
   * Split a path string into its non-empty segments.
   *
   * @param path Path string (absolute or relative).
   * @returns Ordered segments with separators removed; empty for `/` or `''`.
   */
  public split(_path: string): string[] {
    throw new Error('not implemented');
  }

  /**
   * @param path Path string.
   * @returns `true` if the path is absolute (begins with `/`).
   */
  public isAbsolute(_path: string): boolean {
    throw new Error('not implemented');
  }

  /**
   * Render a node's absolute path by walking parent pointers to the root.
   *
   * @param node Any node in the tree.
   * @returns Absolute path; root renders as `/`, nested as `/a/b/c` (no trailing slash).
   */
  public absolutePathOf(_node: FileSystemNode): string {
    throw new Error('not implemented');
  }

  /**
   * Resolve a path to a node, starting from `from` (relative) or `root`
   * (absolute), honouring `.` and `..`.
   *
   * @param path Path to resolve.
   * @param from Directory to resolve relative paths against.
   * @param root Filesystem root, used for absolute paths and as `..` clamp.
   * @returns The resolved node, or `undefined` if any segment is missing.
   * @throws {NotADirectoryError} If a non-final segment names a file.
   */
  public resolve(
    _path: string,
    _from: DirectoryNode,
    _root: DirectoryNode,
  ): FileSystemNode | undefined {
    throw new Error('not implemented');
  }
}
