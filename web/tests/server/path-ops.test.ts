import { describe, expect, it } from 'vitest';
import { FileSystem } from '@core/file-system';
import { InvalidPathError } from '@core/errors';
import { parentAndLeaf } from '../../lib/server/path-ops.js';

describe('parentAndLeaf', () => {
  it('splits /a/b/c into parent dir /a/b and leaf c', () => {
    const fs = new FileSystem();
    fs.makeDirectory(fs.root, 'a');
    const a = fs.resolveDirectory(fs.root, '/a');
    fs.makeDirectory(a, 'b');
    const { dir, leaf } = parentAndLeaf(fs, '/a/b/c');
    expect(leaf).toBe('c');
    expect(fs.pathOf(dir)).toBe('/a/b');
  });

  it('splits /x into root + leaf x', () => {
    const fs = new FileSystem();
    const { dir, leaf } = parentAndLeaf(fs, '/x');
    expect(leaf).toBe('x');
    expect(fs.pathOf(dir)).toBe('/');
  });

  it('throws InvalidPathError for "/" (no leaf)', () => {
    const fs = new FileSystem();
    expect(() => parentAndLeaf(fs, '/')).toThrow(InvalidPathError);
  });

  it('resolves relative .. in the parent portion', () => {
    const fs = new FileSystem();
    fs.makeDirectory(fs.root, 'a');
    const { dir, leaf } = parentAndLeaf(fs, '/a/../target');
    expect(leaf).toBe('target');
    expect(fs.pathOf(dir)).toBe('/');
  });
});
