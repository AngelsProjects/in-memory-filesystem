import { beforeEach, describe, expect, it } from 'vitest';
import { PathResolver } from '../../src/fs/path.js';
import { DirectoryNode, FileNode } from '../../src/fs/nodes.js';
import { NotADirectoryError } from '../../src/fs/errors.js';
import { FixedClock } from '../support/fixed-clock.js';

describe('PathResolver', () => {
  let paths: PathResolver;
  let clock: FixedClock;

  beforeEach(() => {
    paths = new PathResolver();
    clock = new FixedClock();
  });

  describe('isValidName', () => {
    it.each(['a', 'a.txt', 'with-dash', 'with_underscore', 'Mixed123'])(
      'accepts plain name %j',
      (name) => {
        expect(paths.isValidName(name)).toBe(true);
      },
    );

    it.each(['', '.', '..', '/', 'a/b', 'a/', '/a'])('rejects %j', (name) => {
      expect(paths.isValidName(name)).toBe(false);
    });
  });

  describe('isAbsolute', () => {
    it('treats leading slash as absolute', () => {
      expect(paths.isAbsolute('/a/b')).toBe(true);
      expect(paths.isAbsolute('/')).toBe(true);
    });

    it('treats no leading slash as relative', () => {
      expect(paths.isAbsolute('a/b')).toBe(false);
      expect(paths.isAbsolute('..')).toBe(false);
    });
  });

  describe('split', () => {
    it('returns [] for root and empty', () => {
      expect(paths.split('/')).toEqual([]);
      expect(paths.split('')).toEqual([]);
    });

    it('drops separators and empty segments', () => {
      expect(paths.split('/a/b/c')).toEqual(['a', 'b', 'c']);
      expect(paths.split('a//b/')).toEqual(['a', 'b']);
    });
  });

  describe('absolutePathOf', () => {
    it('renders root as /', () => {
      const root = new DirectoryNode('/', null, clock);
      expect(paths.absolutePathOf(root)).toBe('/');
    });

    it('renders nested path without trailing slash', () => {
      const root = new DirectoryNode('/', null, clock);
      const a = new DirectoryNode('a', null, clock);
      const b = new DirectoryNode('b', null, clock);
      root.addChild(a);
      a.addChild(b);
      expect(paths.absolutePathOf(b)).toBe('/a/b');
    });
  });

  describe('resolve', () => {
    let root: DirectoryNode;
    let a: DirectoryNode;
    let b: DirectoryNode;

    beforeEach(() => {
      root = new DirectoryNode('/', null, clock);
      a = new DirectoryNode('a', null, clock);
      b = new DirectoryNode('b', null, clock);
      root.addChild(a);
      a.addChild(b);
    });

    it('resolves an absolute path from root', () => {
      expect(paths.resolve('/a/b', b, root)).toBe(b);
    });

    it('resolves a relative path from cwd', () => {
      expect(paths.resolve('b', a, root)).toBe(b);
    });

    it('honours .. to the parent', () => {
      expect(paths.resolve('..', b, root)).toBe(a);
    });

    it('honours . as no-op', () => {
      expect(paths.resolve('.', a, root)).toBe(a);
    });

    it('clamps .. at root', () => {
      expect(paths.resolve('..', root, root)).toBe(root);
    });

    it('returns undefined for a missing segment', () => {
      expect(paths.resolve('/a/nope', a, root)).toBeUndefined();
    });

    it('throws NotADirectoryError when a non-final segment is a file', () => {
      const f = new FileNode('f', null, clock);
      a.addChild(f);
      expect(() => paths.resolve('/a/f/x', a, root)).toThrow(NotADirectoryError);
    });
  });
});
