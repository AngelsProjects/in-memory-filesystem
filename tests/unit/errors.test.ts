import { describe, expect, it } from 'vitest';
import {
  FileSystemError,
  InvalidPathError,
  IsADirectoryError,
  NameCollisionError,
  NotADirectoryError,
  NotAChildError,
  NotFoundError,
  RemoveRootError,
} from '../../src/fs/errors.js';

describe('error hierarchy', () => {
  const cases = [
    { Ctor: NotFoundError, code: 'NOT_FOUND', make: () => new NotFoundError('x') },
    { Ctor: NotADirectoryError, code: 'NOT_A_DIRECTORY', make: () => new NotADirectoryError('x') },
    { Ctor: IsADirectoryError, code: 'IS_A_DIRECTORY', make: () => new IsADirectoryError('x') },
    { Ctor: NameCollisionError, code: 'NAME_COLLISION', make: () => new NameCollisionError('x') },
    { Ctor: InvalidPathError, code: 'INVALID_PATH', make: () => new InvalidPathError('x') },
    { Ctor: NotAChildError, code: 'NOT_A_CHILD', make: () => new NotAChildError('x') },
    { Ctor: RemoveRootError, code: 'REMOVE_ROOT', make: () => new RemoveRootError() },
  ] as const;

  for (const { Ctor, code, make } of cases) {
    describe(Ctor.name, () => {
      it('extends FileSystemError and the native Error', () => {
        const err = make();
        expect(err).toBeInstanceOf(FileSystemError);
        expect(err).toBeInstanceOf(Error);
      });

      it('carries its stable machine-readable code', () => {
        expect(make().code).toBe(code);
      });

      it('sets name to the subclass name', () => {
        expect(make().name).toBe(Ctor.name);
      });

      it('has a non-empty message', () => {
        expect(make().message.length).toBeGreaterThan(0);
      });
    });
  }

  it('subclasses are distinguishable by instanceof', () => {
    expect(new NotFoundError('a')).not.toBeInstanceOf(NameCollisionError);
  });
});
