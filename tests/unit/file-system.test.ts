import { describe, expect, it } from 'vitest';
import { FileSystem } from '../../src/fs/file-system';
import { DirectoryNode, FileNode } from '../../src/fs/nodes';
import {
  InvalidPathError,
  IsADirectoryError,
  NameCollisionError,
  NotADirectoryError,
  NotFoundError,
  RemoveRootError,
} from '../../src/fs/errors';
import { FixedClock } from '../support/fixed-clock';

/**
 * Structural, stateless filesystem tests. Every operation is given an explicit
 * target directory — there is no cwd here (that lives in Session).
 */
function newFs(): FileSystem {
  return new FileSystem({ clock: new FixedClock() });
}

describe('FileSystem — root', () => {
  it('exposes a root directory', () => {
    expect(newFs().root).toBeInstanceOf(DirectoryNode);
  });

  it('root starts empty', () => {
    const fs = newFs();
    expect(fs.list(fs.root)).toEqual([]);
  });

  it('is stateless: holds no cwd-like accessor', () => {
    const fs = newFs();
    expect('pwd' in (fs as object)).toBe(false);
    expect('cd' in (fs as object)).toBe(false);
  });
});

describe('pathOf', () => {
  it('renders root as /', () => {
    const fs = newFs();
    expect(fs.pathOf(fs.root)).toBe('/');
  });

  it('renders a nested directory without trailing slash', () => {
    const fs = newFs();
    const a = fs.makeDirectory(fs.root, 'a');
    const b = fs.makeDirectory(a, 'b');
    expect(fs.pathOf(b)).toBe('/a/b');
  });

  it('renders a nested file', () => {
    const fs = newFs();
    const a = fs.makeDirectory(fs.root, 'a');
    const f = fs.createFile(a, 'f.txt');
    expect(fs.pathOf(f)).toBe('/a/f.txt');
  });
});

describe('resolveDirectory', () => {
  it('resolves an absolute path from root', () => {
    const fs = newFs();
    const a = fs.makeDirectory(fs.root, 'a');
    const b = fs.makeDirectory(a, 'b');
    expect(fs.resolveDirectory(fs.root, '/a/b')).toBe(b);
  });

  it('resolves a relative path from a directory', () => {
    const fs = newFs();
    const a = fs.makeDirectory(fs.root, 'a');
    const b = fs.makeDirectory(a, 'b');
    expect(fs.resolveDirectory(a, 'b')).toBe(b);
  });

  it('honours .. to the parent', () => {
    const fs = newFs();
    const a = fs.makeDirectory(fs.root, 'a');
    const b = fs.makeDirectory(a, 'b');
    expect(fs.resolveDirectory(b, '..')).toBe(a);
  });

  it('honours . as a no-op', () => {
    const fs = newFs();
    const a = fs.makeDirectory(fs.root, 'a');
    expect(fs.resolveDirectory(a, '.')).toBe(a);
  });

  it('clamps .. at root', () => {
    const fs = newFs();
    expect(fs.resolveDirectory(fs.root, '..')).toBe(fs.root);
  });

  it('throws NotFoundError for a missing segment', () => {
    const fs = newFs();
    expect(() => { fs.resolveDirectory(fs.root, 'nope'); }).toThrow(NotFoundError);
  });

  it('throws NotADirectoryError when a segment is a file', () => {
    const fs = newFs();
    fs.createFile(fs.root, 'file');
    expect(() => { fs.resolveDirectory(fs.root, 'file'); }).toThrow(NotADirectoryError);
  });
});

describe('list', () => {
  it('returns child names in insertion order', () => {
    const fs = newFs();
    fs.makeDirectory(fs.root, 'b');
    fs.makeDirectory(fs.root, 'a');
    fs.createFile(fs.root, 'c');
    expect(fs.list(fs.root)).toEqual(['b', 'a', 'c']);
  });
});

describe('makeDirectory', () => {
  it('creates and returns a child directory', () => {
    const fs = newFs();
    const a = fs.makeDirectory(fs.root, 'a');
    expect(a).toBeInstanceOf(DirectoryNode);
    expect(fs.list(fs.root)).toEqual(['a']);
  });

  it('throws NameCollisionError on an existing name', () => {
    const fs = newFs();
    fs.makeDirectory(fs.root, 'a');
    expect(() => { fs.makeDirectory(fs.root, 'a'); }).toThrow(NameCollisionError);
  });

  it.each(['', '/', '.', '..', 'a/b'])('throws InvalidPathError for %j', (name) => {
    const fs = newFs();
    expect(() => { fs.makeDirectory(fs.root, name); }).toThrow(InvalidPathError);
  });
});

describe('removeDirectory', () => {
  it('removes a child directory', () => {
    const fs = newFs();
    fs.makeDirectory(fs.root, 'a');
    fs.removeDirectory(fs.root, 'a');
    expect(fs.list(fs.root)).toEqual([]);
  });

  it('throws NotFoundError when not a child', () => {
    const fs = newFs();
    expect(() => { fs.removeDirectory(fs.root, 'nope'); }).toThrow(NotFoundError);
  });

  it('throws NotADirectoryError when the child is a file', () => {
    const fs = newFs();
    fs.createFile(fs.root, 'file');
    expect(() => { fs.removeDirectory(fs.root, 'file'); }).toThrow(NotADirectoryError);
  });

  it('throws RemoveRootError when targeting root', () => {
    const fs = newFs();
    expect(() => { fs.removeDirectory(fs.root, '/'); }).toThrow(RemoveRootError);
  });
});

describe('createFile / writeFile / readFile', () => {
  it('creates an empty file', () => {
    const fs = newFs();
    const f = fs.createFile(fs.root, 'a.txt');
    expect(f).toBeInstanceOf(FileNode);
    expect(fs.readFile(fs.root, 'a.txt')).toBe('');
  });

  it('throws NameCollisionError on duplicate create', () => {
    const fs = newFs();
    fs.createFile(fs.root, 'a.txt');
    expect(() => { fs.createFile(fs.root, 'a.txt'); }).toThrow(NameCollisionError);
  });

  it.each(['', '/', '.', '..', 'a/b'])('createFile throws InvalidPathError for %j', (name) => {
    const fs = newFs();
    expect(() => { fs.createFile(fs.root, name); }).toThrow(InvalidPathError);
  });

  it('writes then reads back', () => {
    const fs = newFs();
    fs.createFile(fs.root, 'a.txt');
    fs.writeFile(fs.root, 'a.txt', 'hello');
    expect(fs.readFile(fs.root, 'a.txt')).toBe('hello');
  });

  it('writeFile throws NotFoundError when missing', () => {
    const fs = newFs();
    expect(() => { fs.writeFile(fs.root, 'nope', 'x'); }).toThrow(NotFoundError);
  });

  it('writeFile throws IsADirectoryError on a directory', () => {
    const fs = newFs();
    fs.makeDirectory(fs.root, 'd');
    expect(() => { fs.writeFile(fs.root, 'd', 'x'); }).toThrow(IsADirectoryError);
  });

  it('readFile throws NotFoundError when missing', () => {
    const fs = newFs();
    expect(() => { fs.readFile(fs.root, 'nope'); }).toThrow(NotFoundError);
  });

  it('readFile throws IsADirectoryError on a directory', () => {
    const fs = newFs();
    fs.makeDirectory(fs.root, 'd');
    expect(() => { fs.readFile(fs.root, 'd'); }).toThrow(IsADirectoryError);
  });
});

describe('move', () => {
  it('renames a file within the directory', () => {
    const fs = newFs();
    fs.createFile(fs.root, 'a.txt');
    fs.writeFile(fs.root, 'a.txt', 'data');
    fs.move(fs.root, 'a.txt', 'b.txt');
    expect(fs.list(fs.root)).toEqual(['b.txt']);
    expect(fs.readFile(fs.root, 'b.txt')).toBe('data');
  });

  it('throws NotFoundError when source is missing', () => {
    const fs = newFs();
    expect(() => { fs.move(fs.root, 'nope', 'x'); }).toThrow(NotFoundError);
  });

  it('throws NameCollisionError when destination exists', () => {
    const fs = newFs();
    fs.createFile(fs.root, 'a.txt');
    fs.createFile(fs.root, 'b.txt');
    expect(() => { fs.move(fs.root, 'a.txt', 'b.txt'); }).toThrow(NameCollisionError);
  });

  it('throws IsADirectoryError when source is a directory', () => {
    const fs = newFs();
    fs.makeDirectory(fs.root, 'd');
    expect(() => { fs.move(fs.root, 'd', 'e'); }).toThrow(IsADirectoryError);
  });

  it.each(['', '/', '.', '..', 'a/b'])('throws InvalidPathError for destination %j', (dest) => {
    const fs = newFs();
    fs.createFile(fs.root, 'a.txt');
    expect(() => { fs.move(fs.root, 'a.txt', dest); }).toThrow(InvalidPathError);
  });

  it('collision guard fires before source removal — source still present after NameCollisionError', () => {
    const fs = newFs();
    fs.createFile(fs.root, 'a.txt');
    fs.createFile(fs.root, 'b.txt');
    expect(() => { fs.move(fs.root, 'a.txt', 'b.txt'); }).toThrow(NameCollisionError);
    // source must still exist — data-loss guard
    expect(fs.list(fs.root)).toContain('a.txt');
    expect(fs.list(fs.root)).toContain('b.txt');
  });
});

describe('find', () => {
  it('returns [] when nothing matches', () => {
    const fs = newFs();
    expect(fs.find(fs.root, 'ghost')).toEqual([]);
  });

  it('finds a single match with absolute path', () => {
    const fs = newFs();
    const a = fs.makeDirectory(fs.root, 'a');
    fs.createFile(a, 'target');
    expect(fs.find(fs.root, 'target')).toEqual(['/a/target']);
  });

  it('finds every match across the subtree', () => {
    const fs = newFs();
    const a = fs.makeDirectory(fs.root, 'a');
    const b = fs.makeDirectory(fs.root, 'b');
    fs.createFile(a, 'dup');
    fs.createFile(b, 'dup');
    expect(fs.find(fs.root, 'dup').sort()).toEqual(['/a/dup', '/b/dup']);
  });

  it('searches only the given subtree', () => {
    const fs = newFs();
    fs.createFile(fs.root, 'dup');
    const a = fs.makeDirectory(fs.root, 'a');
    fs.createFile(a, 'dup');
    expect(fs.find(a, 'dup')).toEqual(['/a/dup']);
  });

  it('matches directories as well as files', () => {
    const fs = newFs();
    const a = fs.makeDirectory(fs.root, 'a');
    fs.makeDirectory(a, 'target');
    expect(fs.find(fs.root, 'target')).toEqual(['/a/target']);
  });
});
