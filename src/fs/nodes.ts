/**
 * Node model for the in-memory filesystem: an abstract base plus a file leaf and
 * a directory branch, with parent pointers and `Map`-keyed children.
 *
 * ## Interface segregation seam (documented for future extensions)
 *
 * Behavioural capabilities are split into narrow interfaces so new node kinds
 * (symlinks, permissioned nodes, hardlinks) can opt into exactly what they
 * support without forcing every node to implement everything:
 *
 * - {@link Named}      — has a `name` and a `parent` (every node).
 * - {@link Timestamped} — exposes `createdAt`/`updatedAt`.
 * - {@link Readable}   — content can be read (files; a future symlink target).
 * - {@link Writable}   — content can be replaced (files).
 * - {@link Traversable} — has named children that can be navigated (directories).
 *
 * Read paths depend only on {@link Readable}/{@link Traversable}; mutation paths
 * on {@link Writable}. A symlink would implement {@link Named} + {@link Readable}
 * (resolving its target) without becoming {@link Writable} or {@link Traversable}.
 * Permissions would slot in as an orthogonal interface guarding these — no
 * existing class changes (Open/Closed + Interface Segregation).
 *
 * @module
 */

import type { Clock } from './clock.js';
import { NameCollisionError, NotFoundError } from './errors.js';

/** Has a name and a parent directory (root's parent is `null`). */
export interface Named {
  readonly name: string;
  readonly parent: DirectoryNode | null;
}

/** Carries creation and last-modification timestamps. */
export interface Timestamped {
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** Content can be read as a string. */
export interface Readable {
  /** @returns The current string content. */
  read(): string;
}

/** Content can be replaced. */
export interface Writable {
  /**
   * Replace the content and bump `updatedAt`.
   * @param content The new content.
   */
  write(content: string): void;
}

/** Has named children that can be navigated and mutated. */
export interface Traversable {
  /**
   * Look up a direct child by name.
   * @param name The child's name.
   * @returns The child node, or `undefined` if absent.
   */
  getChild(name: string): FileSystemNode | undefined;

  /** @returns Child names in insertion order. */
  childNames(): string[];
}

/**
 * Abstract base for every filesystem node.
 *
 * Owns identity (`name`, `parent`) and timestamps. Timestamps are sourced from
 * an injected {@link Clock} so behaviour stays deterministic in tests.
 */
export abstract class FileSystemNode implements Named, Timestamped {
  public readonly createdAt: Date;
  public updatedAt: Date;

  /**
   * @param name   This node's name within its parent (root uses `'/'`).
   * @param parent The owning directory, or `null` for root.
   * @param clock  Time source used to stamp `createdAt`/`updatedAt`.
   */
  protected constructor(
    public readonly name: string,
    public parent: DirectoryNode | null,
    protected readonly clock: Clock,
  ) {
    const now = clock.now();
    this.createdAt = now;
    this.updatedAt = now;
  }

  /** Type guard: is this node a {@link DirectoryNode}? */
  public abstract isDirectory(): this is DirectoryNode;

  /** Type guard: is this node a {@link FileNode}? */
  public abstract isFile(): this is FileNode;
}

/**
 * A file: a leaf node holding string content.
 *
 * Implements {@link Readable} and {@link Writable}; never {@link Traversable}.
 */
export class FileNode extends FileSystemNode implements Readable, Writable {
  private content: string;

  /**
   * @param name    File name.
   * @param parent  Owning directory.
   * @param clock   Time source.
   * @param content Initial content (defaults to empty).
   */
  public constructor(
    name: string,
    parent: DirectoryNode | null,
    clock: Clock,
    content = '',
  ) {
    super(name, parent, clock);
    this.content = content;
  }

  /** @inheritDoc */
  public override isDirectory(): this is DirectoryNode {
    return false;
  }

  /** @inheritDoc */
  public override isFile(): this is FileNode {
    return true;
  }

  /** @inheritDoc */
  public read(): string {
    return this.content;
  }

  /** @inheritDoc */
  public write(content: string): void {
    this.content = content;
    this.updatedAt = this.clock.now();
  }
}

/**
 * A directory: a branch node mapping child names to nodes.
 *
 * Implements {@link Traversable}; never {@link Readable}/{@link Writable}.
 *
 * Children are stored in a `Map<string, FileSystemNode>` rather than a plain
 * object `{}` for two reasons:
 *   1. O(1) average lookup/insert/delete with preserved insertion order.
 *   2. **Prototype-pollution safety**: a plain object inherits keys like
 *      `__proto__`, `constructor`, and `toString` from `Object.prototype`, so
 *      a caller creating a directory named `"__proto__"` could corrupt the
 *      prototype chain. `Map` has no such inheritance — any string is a safe key.
 */
export class DirectoryNode extends FileSystemNode implements Traversable {
  // Map<name, child> — O(1) average for all child operations.
  private readonly children: Map<string, FileSystemNode> = new Map();

  /**
   * @param name   Directory name (`'/'` for root).
   * @param parent Owning directory, or `null` for root.
   * @param clock  Time source.
   */
  public constructor(name: string, parent: DirectoryNode | null, clock: Clock) {
    super(name, parent, clock);
  }

  /** @inheritDoc */
  public override isDirectory(): this is DirectoryNode {
    return true;
  }

  /** @inheritDoc */
  public override isFile(): this is FileNode {
    return false;
  }

  /** O(1) average. @inheritDoc */
  public getChild(name: string): FileSystemNode | undefined {
    return this.children.get(name);
  }

  /** O(k) — materialises child names in Map insertion order. @inheritDoc */
  public childNames(): string[] {
    return [...this.children.keys()];
  }

  /**
   * Insert a child, re-parenting it under this directory.
   * O(1) average.
   * @param node The node to add.
   * @throws {NameCollisionError} If a child with the same name already exists.
   */
  public addChild(node: FileSystemNode): void {
    if (this.children.has(node.name)) {
      throw new NameCollisionError(node.name);
    }
    this.children.set(node.name, node);
    node.parent = this;
  }

  /**
   * Remove a direct child by name.
   * O(1) average.
   * @param name The child's name.
   * @returns The removed node.
   * @throws {NotFoundError} If no such child exists.
   */
  public removeChild(name: string): FileSystemNode {
    const child = this.children.get(name);
    if (child === undefined) {
      throw new NotFoundError(name);
    }
    this.children.delete(name);
    return child;
  }
}
