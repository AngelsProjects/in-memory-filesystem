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
 * ## Path traversal safety
 *
 * `isValidName` rejects empty strings, `.`, `..`, and any string containing `/`.
 * This prevents:
 *   - Directory traversal via `..` smuggled into a name
 *   - Ambiguous paths via embedded separators
 *   - Collisions with navigation tokens in `resolve`
 *
 * Prototype-pollution via attacker-controlled keys (e.g. `"__proto__"`,
 * `"constructor"`) is handled by using `Map` for children (see nodes.ts) rather
 * than plain objects, so even if a non-reserved name like `"__proto__"` were
 * allowed here, the tree would remain safe. We do NOT add extra rejections for
 * those strings: the Map is the correct defence, and over-rejecting valid names
 * would be a usability bug.
 *
 * @module
 */

import { NotADirectoryError } from './errors.js';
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
   * Rejects these to prevent directory-traversal smuggling via embedded separators
   * or navigation tokens.
   *
   * @param name Candidate name.
   * @returns `true` if usable as a child name.
   */
  public isValidName(name: string): boolean {
    return name.length > 0 && !name.includes(SEPARATOR) && name !== CURRENT_DIR && name !== PARENT_DIR;
  }

  /**
   * Split a path string into its non-empty segments.
   *
   * @param path Path string (absolute or relative).
   * @returns Ordered segments with separators removed; empty for `/` or `''`.
   */
  public split(path: string): string[] {
    return path.split(SEPARATOR).filter((s) => s.length > 0);
  }

  /**
   * @param path Path string.
   * @returns `true` if the path is absolute (begins with `/`).
   */
  public isAbsolute(path: string): boolean {
    return path.startsWith(SEPARATOR);
  }

  /**
   * Render a node's absolute path by walking parent pointers to the root.
   * O(d) — one step per ancestor.
   *
   * @param node Any node in the tree.
   * @returns Absolute path; root renders as `/`, nested as `/a/b/c` (no trailing slash).
   */
  public absolutePathOf(node: FileSystemNode): string {
    const segments: string[] = [];
    let current: FileSystemNode = node;
    while (current.parent !== null) {
      segments.push(current.name);
      current = current.parent;
    }
    // `current` is now root; segments are leaf→root, reverse for root→leaf.
    if (segments.length === 0) return SEPARATOR;
    return SEPARATOR + segments.reverse().join(SEPARATOR);
  }

  /**
   * Resolve a path to a node, starting from `from` (relative) or `root`
   * (absolute), honouring `.` and `..`.
   *
   * O(length of path segments).
   *
   * @param path Path to resolve.
   * @param from Directory to resolve relative paths against.
   * @param root Filesystem root, used for absolute paths and as `..` clamp.
   * @returns The resolved node, or `undefined` if any segment is missing.
   * @throws {NotADirectoryError} If a non-final segment names a file.
   */
  public resolve(
    path: string,
    from: DirectoryNode,
    root: DirectoryNode,
  ): FileSystemNode | undefined {
    // Bare "/" resolves to root immediately.
    if (path === SEPARATOR) return root;

    const segments = this.split(path);
    let current: FileSystemNode = this.isAbsolute(path) ? root : from;

    for (const segment of segments) {
      if (segment === CURRENT_DIR) continue;

      if (segment === PARENT_DIR) {
        // Clamp at root: root.parent === null → stay at root.
        if (current.isDirectory() && current.parent !== null) {
          current = current.parent;
        }
        continue;
      }

      // Traversing into a non-directory is an error only when more segments follow
      // OR when this is the segment we're currently stepping through.
      if (!current.isDirectory()) {
        throw new NotADirectoryError(current.name);
      }

      const next = current.getChild(segment);
      if (next === undefined) return undefined;
      current = next;
    }

    return current;
  }
}
