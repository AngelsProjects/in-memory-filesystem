import { describe, expect, it } from 'vitest';
import { FileSystem } from '../../src/fs/file-system';
import { Session } from '../../src/fs/session';
import {
  InvalidPathError,
  IsADirectoryError,
  NameCollisionError,
  NotADirectoryError,
  NotFoundError,
  RemoveRootError,
} from '../../src/fs/errors';
import { FixedClock } from '../support/fixed-clock';

/** A fresh session over its own filesystem (the shell-facing surface). */
function newSession(): Session {
  return new Session(new FileSystem({ clock: new FixedClock() }));
}

describe('Session — initial state', () => {
  it('starts at root', () => {
    expect(newSession().pwd()).toBe('/');
  });

  it('root starts empty', () => {
    expect(newSession().ls()).toEqual([]);
  });
});

describe('pwd', () => {
  it('renders root as /', () => {
    expect(newSession().pwd()).toBe('/');
  });

  it('renders nested path without trailing slash', () => {
    const s = newSession();
    s.mkdir('a');
    s.cd('a');
    s.mkdir('b');
    s.cd('b');
    expect(s.pwd()).toBe('/a/b');
  });
});

describe('mkdir', () => {
  it('creates a child directory in the cwd', () => {
    const s = newSession();
    s.mkdir('docs');
    expect(s.ls()).toEqual(['docs']);
  });

  it('throws NameCollisionError on an existing name', () => {
    const s = newSession();
    s.mkdir('docs');
    expect(() => { s.mkdir('docs'); }).toThrow(NameCollisionError);
  });

  it('collides against an existing file too', () => {
    const s = newSession();
    s.touch('docs');
    expect(() => { s.mkdir('docs'); }).toThrow(NameCollisionError);
  });

  it.each(['', '/', '.', '..', 'a/b'])('throws InvalidPathError for %j', (name) => {
    expect(() => { newSession().mkdir(name); }).toThrow(InvalidPathError);
  });
});

describe('ls', () => {
  it('returns child names in insertion order', () => {
    const s = newSession();
    s.mkdir('b');
    s.mkdir('a');
    s.touch('c');
    expect(s.ls()).toEqual(['b', 'a', 'c']);
  });

  it('returns [] for an empty directory', () => {
    const s = newSession();
    s.mkdir('empty');
    s.cd('empty');
    expect(s.ls()).toEqual([]);
  });
});

describe('cd', () => {
  it('descends into a child directory', () => {
    const s = newSession();
    s.mkdir('a');
    s.cd('a');
    expect(s.pwd()).toBe('/a');
  });

  it('.. ascends to the parent', () => {
    const s = newSession();
    s.mkdir('a');
    s.cd('a');
    s.cd('..');
    expect(s.pwd()).toBe('/');
  });

  it('.. at root is a no-op', () => {
    const s = newSession();
    s.cd('..');
    expect(s.pwd()).toBe('/');
  });

  it('. is a no-op', () => {
    const s = newSession();
    s.mkdir('a');
    s.cd('a');
    s.cd('.');
    expect(s.pwd()).toBe('/a');
  });

  it('/ returns to root', () => {
    const s = newSession();
    s.mkdir('a');
    s.cd('a');
    s.cd('/');
    expect(s.pwd()).toBe('/');
  });

  it('throws NotFoundError for a missing target', () => {
    expect(() => { newSession().cd('nope'); }).toThrow(NotFoundError);
  });

  it('throws NotADirectoryError when target is a file', () => {
    const s = newSession();
    s.touch('file');
    expect(() => { s.cd('file'); }).toThrow(NotADirectoryError);
  });
});

describe('rmdir', () => {
  it('removes a child directory', () => {
    const s = newSession();
    s.mkdir('a');
    s.rmdir('a');
    expect(s.ls()).toEqual([]);
  });

  it('removes a non-empty directory recursively', () => {
    const s = newSession();
    s.mkdir('a');
    s.cd('a');
    s.mkdir('b');
    s.touch('c');
    s.cd('..');
    s.rmdir('a');
    expect(s.ls()).toEqual([]);
  });

  it('throws NotFoundError when the name is not a child', () => {
    expect(() => { newSession().rmdir('nope'); }).toThrow(NotFoundError);
  });

  it('throws NotADirectoryError when the child is a file', () => {
    const s = newSession();
    s.touch('file');
    expect(() => { s.rmdir('file'); }).toThrow(NotADirectoryError);
  });

  it('throws RemoveRootError when targeting root', () => {
    expect(() => { newSession().rmdir('/'); }).toThrow(RemoveRootError);
  });
});

describe('touch', () => {
  it('creates an empty file', () => {
    const s = newSession();
    s.touch('a.txt');
    expect(s.ls()).toEqual(['a.txt']);
    expect(s.read('a.txt')).toBe('');
  });

  it('throws NameCollisionError on an existing name', () => {
    const s = newSession();
    s.touch('a.txt');
    expect(() => { s.touch('a.txt'); }).toThrow(NameCollisionError);
  });

  it.each(['', '/', '.', '..', 'a/b'])('throws InvalidPathError for %j', (name) => {
    expect(() => { newSession().touch(name); }).toThrow(InvalidPathError);
  });
});

describe('write / read', () => {
  it('writes then reads back content', () => {
    const s = newSession();
    s.touch('a.txt');
    s.write('a.txt', 'hello');
    expect(s.read('a.txt')).toBe('hello');
  });

  it('write replaces existing content', () => {
    const s = newSession();
    s.touch('a.txt');
    s.write('a.txt', 'one');
    s.write('a.txt', 'two');
    expect(s.read('a.txt')).toBe('two');
  });

  it('write throws NotFoundError when the file is missing', () => {
    expect(() => { newSession().write('nope', 'x'); }).toThrow(NotFoundError);
  });

  it('write throws IsADirectoryError when target is a directory', () => {
    const s = newSession();
    s.mkdir('d');
    expect(() => { s.write('d', 'x'); }).toThrow(IsADirectoryError);
  });

  it('read throws NotFoundError when the file is missing', () => {
    expect(() => { newSession().read('nope'); }).toThrow(NotFoundError);
  });

  it('read throws IsADirectoryError when target is a directory', () => {
    const s = newSession();
    s.mkdir('d');
    expect(() => { s.read('d'); }).toThrow(IsADirectoryError);
  });
});

describe('mv', () => {
  it('renames a file within the directory', () => {
    const s = newSession();
    s.touch('a.txt');
    s.write('a.txt', 'data');
    s.mv('a.txt', 'b.txt');
    expect(s.ls()).toEqual(['b.txt']);
    expect(s.read('b.txt')).toBe('data');
  });

  it('throws NotFoundError when source is missing', () => {
    expect(() => { newSession().mv('nope', 'x'); }).toThrow(NotFoundError);
  });

  it('throws NameCollisionError when destination exists', () => {
    const s = newSession();
    s.touch('a.txt');
    s.touch('b.txt');
    expect(() => { s.mv('a.txt', 'b.txt'); }).toThrow(NameCollisionError);
  });

  it('throws IsADirectoryError when source is a directory', () => {
    const s = newSession();
    s.mkdir('d');
    expect(() => { s.mv('d', 'e'); }).toThrow(IsADirectoryError);
  });

  it.each(['', '/', '.', '..', 'a/b'])('throws InvalidPathError for destination %j', (dest) => {
    const s = newSession();
    s.touch('a.txt');
    expect(() => { s.mv('a.txt', dest); }).toThrow(InvalidPathError);
  });
});

describe('find', () => {
  it('returns [] when nothing matches', () => {
    expect(newSession().find('ghost')).toEqual([]);
  });

  it('finds a single match with absolute path', () => {
    const s = newSession();
    s.mkdir('a');
    s.cd('a');
    s.touch('target');
    s.cd('/');
    expect(s.find('target')).toEqual(['/a/target']);
  });

  it('finds every match across the subtree', () => {
    const s = newSession();
    s.mkdir('a');
    s.mkdir('b');
    s.cd('a');
    s.touch('dup');
    s.cd('..');
    s.cd('b');
    s.touch('dup');
    s.cd('/');
    expect(s.find('dup').sort()).toEqual(['/a/dup', '/b/dup']);
  });

  it('searches only the cwd subtree, not siblings above', () => {
    const s = newSession();
    s.touch('dup');
    s.mkdir('a');
    s.cd('a');
    s.touch('dup');
    expect(s.find('dup')).toEqual(['/a/dup']);
  });

  it('matches directories as well as files', () => {
    const s = newSession();
    s.mkdir('a');
    s.cd('a');
    s.mkdir('target');
    s.cd('/');
    expect(s.find('target')).toEqual(['/a/target']);
  });
});

describe('mv — hardening', () => {
  it('source file still in tree after NameCollisionError (no data loss)', () => {
    const s = newSession();
    s.touch('a.txt');
    s.touch('b.txt');
    expect(() => { s.mv('a.txt', 'b.txt'); }).toThrow(NameCollisionError);
    // Both files must still exist — collision guard must fire before removal.
    expect(s.ls()).toContain('a.txt');
    expect(s.ls()).toContain('b.txt');
  });

  it('mv to same name (self-rename) throws NameCollisionError', () => {
    // The destination 'a.txt' already exists (it IS the source), so
    // NameCollisionError is thrown before any mutation occurs.
    const s = newSession();
    s.touch('a.txt');
    expect(() => { s.mv('a.txt', 'a.txt'); }).toThrow(NameCollisionError);
    expect(s.ls()).toEqual(['a.txt']);
  });
});

describe('find — hardening', () => {
  it('returns [] from an empty directory', () => {
    const s = newSession();
    expect(s.find('anything')).toEqual([]);
  });

  it('find from deeply nested cwd returns absolute paths', () => {
    const s = newSession();
    s.mkdir('a');
    s.cd('a');
    s.mkdir('b');
    s.cd('b');
    s.mkdir('c');
    s.cd('c');
    s.touch('deep.txt');
    // cwd = /a/b/c; find should search the subtree of /a/b/c
    expect(s.find('deep.txt')).toEqual(['/a/b/c/deep.txt']);
  });
});

describe('ls — insertion order', () => {
  it('returns names in insertion order (Map preserves insertion order)', () => {
    // Documented behaviour: insertion order, not lexicographic order.
    const s = newSession();
    s.mkdir('z');
    s.mkdir('a');
    s.touch('m');
    expect(s.ls()).toEqual(['z', 'a', 'm']);
  });
});

describe('performance', () => {
  it('find across a 1000-node tree completes in under 100ms', () => {
    const s = newSession();
    // Build a wide tree: 50 dirs at root, 20 files each = 1000 nodes.
    for (let i = 0; i < 50; i++) {
      s.mkdir(`dir${String(i)}`);
      s.cd(`dir${String(i)}`);
      for (let j = 0; j < 20; j++) {
        s.touch(`file${String(j)}.txt`);
      }
      s.cd('..');
    }
    s.touch('needle.txt');

    const start = performance.now();
    const results = s.find('needle.txt');
    const elapsed = performance.now() - start;

    expect(results).toEqual(['/needle.txt']);
    expect(elapsed).toBeLessThan(100);
  });
});

describe('independent sessions share one FileSystem', () => {
  it('two sessions over the same tree see each other’s mutations but keep separate cwd', () => {
    const fs = new FileSystem({ clock: new FixedClock() });
    const a = new Session(fs);
    const b = new Session(fs);

    a.mkdir('shared');
    a.cd('shared');

    // b sees the new directory (shared tree) but stays at root (separate cwd).
    expect(b.ls()).toEqual(['shared']);
    expect(b.pwd()).toBe('/');
    expect(a.pwd()).toBe('/shared');
  });
});

describe('exact spec example sequence', () => {
  it('runs the prompt scenario end to end', () => {
    const s = newSession();

    // school/homework/{math,lunch,history,spanish}
    s.mkdir('school');
    s.cd('school');
    s.mkdir('homework');
    s.cd('homework');
    s.mkdir('math');
    s.mkdir('lunch');
    s.mkdir('history');
    s.mkdir('spanish');

    // delete lunch -> ls == [math, history, spanish]
    s.rmdir('lunch');
    expect(s.ls()).toEqual(['math', 'history', 'spanish']);

    // pwd == /school/homework
    expect(s.pwd()).toBe('/school/homework');

    // cd .. ; mkdir cheatsheet ; ls == [homework, cheatsheet]
    s.cd('..');
    s.mkdir('cheatsheet');
    expect(s.ls()).toEqual(['homework', 'cheatsheet']);

    // delete cheatsheet ; cd .. ; pwd == /
    s.rmdir('cheatsheet');
    s.cd('..');
    expect(s.pwd()).toBe('/');
  });
});
