/**
 * Typed error hierarchy for the in-memory filesystem.
 *
 * Why a class hierarchy: callers branch on the error *class* (or its stable
 * {@link FileSystemError.code}) rather than parsing message text, and the web
 * layer maps each class to an HTTP status code in exactly one place. New error
 * kinds (e.g. a future `PermissionDeniedError`) extend the base without touching
 * existing call sites — Open/Closed for errors.
 *
 * @module
 */

/**
 * Machine-readable, stable discriminants for every {@link FileSystemError}.
 *
 * These strings are part of the public contract (logged, mapped to HTTP status
 * codes, asserted in tests). Never repurpose an existing code.
 */
export type FileSystemErrorCode =
  | 'NOT_FOUND'
  | 'NOT_A_DIRECTORY'
  | 'IS_A_DIRECTORY'
  | 'NAME_COLLISION'
  | 'INVALID_PATH'
  | 'NOT_A_CHILD'
  | 'REMOVE_ROOT';

/**
 * Base class for every error thrown by the filesystem core.
 *
 * @remarks
 * Always throw the *most specific* subclass. Catch this base only when a handler
 * genuinely treats all filesystem failures uniformly.
 */
export abstract class FileSystemError extends Error {
  /** Stable, machine-readable discriminant. Prefer this over {@link name} for branching. */
  public abstract readonly code: FileSystemErrorCode;

  protected constructor(message: string) {
    super(message);
    // Ensure `instanceof` works and `name` matches the subclass under transpilation.
    this.name = new.target.name;
  }
}

/**
 * A referenced name does not exist in the relevant directory or subtree.
 *
 * Raised by: `cd`, `rmdir`, `write`, `read`, `mv` (source).
 */
export class NotFoundError extends FileSystemError {
  public readonly code = 'NOT_FOUND' as const;

  /** @param name The missing entry's name (or path segment) for the message. */
  public constructor(name: string) {
    super(`No such file or directory: '${name}'`);
  }
}

/**
 * An operation that requires a directory was given a file.
 *
 * Raised by: `cd` (target is a file), `rmdir` (target is a file).
 */
export class NotADirectoryError extends FileSystemError {
  public readonly code = 'NOT_A_DIRECTORY' as const;

  /** @param name The offending entry's name. */
  public constructor(name: string) {
    super(`Not a directory: '${name}'`);
  }
}

/**
 * An operation that requires a file was given a directory.
 *
 * Raised by: `write`, `read`, `mv` (source is a directory).
 */
export class IsADirectoryError extends FileSystemError {
  public readonly code = 'IS_A_DIRECTORY' as const;

  /** @param name The offending entry's name. */
  public constructor(name: string) {
    super(`Is a directory: '${name}'`);
  }
}

/**
 * A create/rename target name is already taken in the destination directory.
 *
 * Raised by: `mkdir`, `touch`, `mv` (destination).
 */
export class NameCollisionError extends FileSystemError {
  public readonly code = 'NAME_COLLISION' as const;

  /** @param name The colliding name. */
  public constructor(name: string) {
    super(`Name already exists: '${name}'`);
  }
}

/**
 * A supplied name or path is syntactically invalid (empty, contains `/`,
 * or is a reserved segment like `.`/`..` where a plain name is required).
 *
 * Raised by: `mkdir`, `touch`, `mv` (destination).
 */
export class InvalidPathError extends FileSystemError {
  public readonly code = 'INVALID_PATH' as const;

  /** @param value The rejected name/path. */
  public constructor(value: string) {
    super(`Invalid path: '${value}'`);
  }
}

/**
 * A node expected to be a direct child of a given directory is not.
 *
 * Raised by internal invariants / future path operations where a parent–child
 * relationship is asserted.
 */
export class NotAChildError extends FileSystemError {
  public readonly code = 'NOT_A_CHILD' as const;

  /** @param name The entry that was not the expected child. */
  public constructor(name: string) {
    super(`Not a child of the directory: '${name}'`);
  }
}

/**
 * An attempt to remove the filesystem root `/`.
 *
 * Raised by: `rmdir` when the target resolves to root.
 */
export class RemoveRootError extends FileSystemError {
  public readonly code = 'REMOVE_ROOT' as const;

  public constructor() {
    super('Cannot remove the filesystem root');
  }
}
