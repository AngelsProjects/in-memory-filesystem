import { describe, expect, it } from 'vitest';
import { FileSystem } from '../../src/fs/file-system.js';
import {
  InvalidPathError,
  IsADirectoryError,
  NameCollisionError,
  NotADirectoryError,
  NotFoundError,
  RemoveRootError,
} from '../../src/fs/errors.js';
import { FixedClock } from '../support/fixed-clock.js';

function newFs(): FileSystem {
  return new FileSystem({ clock: new FixedClock() });
}

describe('FileSystem — initial state', () => {
  it('starts at root', () => {
    expect(newFs().pwd()).toBe('/');
  });

  it('root starts empty', () => {
    expect(newFs().ls()).toEqual([]);
  });
});

describe('pwd', () => {
  it('renders root as /', () => {
    expect(newFs().pwd()).toBe('/');
  });

  it('renders nested path without trailing slash', () => {
    const fs = newFs();
    fs.mkdir('a');
    fs.cd('a');
    fs.mkdir('b');
    fs.cd('b');
    expect(fs.pwd()).toBe('/a/b');
  });
});

describe('mkdir', () => {
  it('creates a child directory in the cwd', () => {
    const fs = newFs();
    fs.mkdir('docs');
    expect(fs.ls()).toEqual(['docs']);
  });

  it('throws NameCollisionError on an existing name', () => {
    const fs = newFs();
    fs.mkdir('docs');
    expect(() => fs.mkdir('docs')).toThrow(NameCollisionError);
  });

  it('collides against an existing file too', () => {
    const fs = newFs();
    fs.touch('docs');
    expect(() => fs.mkdir('docs')).toThrow(NameCollisionError);
  });

  it.each(['', '/', '.', '..', 'a/b'])('throws InvalidPathError for %j', (name) => {
    expect(() => newFs().mkdir(name)).toThrow(InvalidPathError);
  });
});

describe('ls', () => {
  it('returns child names in insertion order', () => {
    const fs = newFs();
    fs.mkdir('b');
    fs.mkdir('a');
    fs.touch('c');
    expect(fs.ls()).toEqual(['b', 'a', 'c']);
  });

  it('returns [] for an empty directory', () => {
    const fs = newFs();
    fs.mkdir('empty');
    fs.cd('empty');
    expect(fs.ls()).toEqual([]);
  });
});

describe('cd', () => {
  it('descends into a child directory', () => {
    const fs = newFs();
    fs.mkdir('a');
    fs.cd('a');
    expect(fs.pwd()).toBe('/a');
  });

  it('.. ascends to the parent', () => {
    const fs = newFs();
    fs.mkdir('a');
    fs.cd('a');
    fs.cd('..');
    expect(fs.pwd()).toBe('/');
  });

  it('.. at root is a no-op', () => {
    const fs = newFs();
    fs.cd('..');
    expect(fs.pwd()).toBe('/');
  });

  it('. is a no-op', () => {
    const fs = newFs();
    fs.mkdir('a');
    fs.cd('a');
    fs.cd('.');
    expect(fs.pwd()).toBe('/a');
  });

  it('/ returns to root', () => {
    const fs = newFs();
    fs.mkdir('a');
    fs.cd('a');
    fs.cd('/');
    expect(fs.pwd()).toBe('/');
  });

  it('throws NotFoundError for a missing target', () => {
    expect(() => newFs().cd('nope')).toThrow(NotFoundError);
  });

  it('throws NotADirectoryError when target is a file', () => {
    const fs = newFs();
    fs.touch('file');
    expect(() => fs.cd('file')).toThrow(NotADirectoryError);
  });
});

describe('rmdir', () => {
  it('removes a child directory', () => {
    const fs = newFs();
    fs.mkdir('a');
    fs.rmdir('a');
    expect(fs.ls()).toEqual([]);
  });

  it('removes a non-empty directory recursively', () => {
    const fs = newFs();
    fs.mkdir('a');
    fs.cd('a');
    fs.mkdir('b');
    fs.touch('c');
    fs.cd('..');
    fs.rmdir('a');
    expect(fs.ls()).toEqual([]);
  });

  it('throws NotFoundError when the name is not a child', () => {
    expect(() => newFs().rmdir('nope')).toThrow(NotFoundError);
  });

  it('throws NotADirectoryError when the child is a file', () => {
    const fs = newFs();
    fs.touch('file');
    expect(() => fs.rmdir('file')).toThrow(NotADirectoryError);
  });

  it('throws RemoveRootError when targeting root', () => {
    expect(() => newFs().rmdir('/')).toThrow(RemoveRootError);
  });
});

describe('touch', () => {
  it('creates an empty file', () => {
    const fs = newFs();
    fs.touch('a.txt');
    expect(fs.ls()).toEqual(['a.txt']);
    expect(fs.read('a.txt')).toBe('');
  });

  it('throws NameCollisionError on an existing name', () => {
    const fs = newFs();
    fs.touch('a.txt');
    expect(() => fs.touch('a.txt')).toThrow(NameCollisionError);
  });

  it.each(['', '/', '.', '..', 'a/b'])('throws InvalidPathError for %j', (name) => {
    expect(() => newFs().touch(name)).toThrow(InvalidPathError);
  });
});

describe('write / read', () => {
  it('writes then reads back content', () => {
    const fs = newFs();
    fs.touch('a.txt');
    fs.write('a.txt', 'hello');
    expect(fs.read('a.txt')).toBe('hello');
  });

  it('write replaces existing content', () => {
    const fs = newFs();
    fs.touch('a.txt');
    fs.write('a.txt', 'one');
    fs.write('a.txt', 'two');
    expect(fs.read('a.txt')).toBe('two');
  });

  it('write throws NotFoundError when the file is missing', () => {
    expect(() => newFs().write('nope', 'x')).toThrow(NotFoundError);
  });

  it('write throws IsADirectoryError when target is a directory', () => {
    const fs = newFs();
    fs.mkdir('d');
    expect(() => fs.write('d', 'x')).toThrow(IsADirectoryError);
  });

  it('read throws NotFoundError when the file is missing', () => {
    expect(() => newFs().read('nope')).toThrow(NotFoundError);
  });

  it('read throws IsADirectoryError when target is a directory', () => {
    const fs = newFs();
    fs.mkdir('d');
    expect(() => fs.read('d')).toThrow(IsADirectoryError);
  });
});

describe('mv', () => {
  it('renames a file within the directory', () => {
    const fs = newFs();
    fs.touch('a.txt');
    fs.write('a.txt', 'data');
    fs.mv('a.txt', 'b.txt');
    expect(fs.ls()).toEqual(['b.txt']);
    expect(fs.read('b.txt')).toBe('data');
  });

  it('throws NotFoundError when source is missing', () => {
    expect(() => newFs().mv('nope', 'x')).toThrow(NotFoundError);
  });

  it('throws NameCollisionError when destination exists', () => {
    const fs = newFs();
    fs.touch('a.txt');
    fs.touch('b.txt');
    expect(() => fs.mv('a.txt', 'b.txt')).toThrow(NameCollisionError);
  });

  it('throws IsADirectoryError when source is a directory', () => {
    const fs = newFs();
    fs.mkdir('d');
    expect(() => fs.mv('d', 'e')).toThrow(IsADirectoryError);
  });

  it.each(['', '/', '.', '..', 'a/b'])(
    'throws InvalidPathError for destination %j',
    (dest) => {
      const fs = newFs();
      fs.touch('a.txt');
      expect(() => fs.mv('a.txt', dest)).toThrow(InvalidPathError);
    },
  );
});

describe('find', () => {
  it('returns [] when nothing matches', () => {
    expect(newFs().find('ghost')).toEqual([]);
  });

  it('finds a single match with absolute path', () => {
    const fs = newFs();
    fs.mkdir('a');
    fs.cd('a');
    fs.touch('target');
    fs.cd('/');
    expect(fs.find('target')).toEqual(['/a/target']);
  });

  it('finds every match across the subtree', () => {
    const fs = newFs();
    fs.mkdir('a');
    fs.mkdir('b');
    fs.cd('a');
    fs.touch('dup');
    fs.cd('..');
    fs.cd('b');
    fs.touch('dup');
    fs.cd('/');
    expect(fs.find('dup').sort()).toEqual(['/a/dup', '/b/dup']);
  });

  it('searches only the cwd subtree, not siblings above', () => {
    const fs = newFs();
    fs.touch('dup');
    fs.mkdir('a');
    fs.cd('a');
    fs.touch('dup');
    expect(fs.find('dup')).toEqual(['/a/dup']);
  });

  it('matches directories as well as files', () => {
    const fs = newFs();
    fs.mkdir('a');
    fs.cd('a');
    fs.mkdir('target');
    fs.cd('/');
    expect(fs.find('target')).toEqual(['/a/target']);
  });
});

describe('exact spec example sequence', () => {
  it('runs the prompt scenario end to end', () => {
    const fs = newFs();

    // school/homework/{math,lunch,history,spanish}
    fs.mkdir('school');
    fs.cd('school');
    fs.mkdir('homework');
    fs.cd('homework');
    fs.mkdir('math');
    fs.mkdir('lunch');
    fs.mkdir('history');
    fs.mkdir('spanish');

    // delete lunch -> ls == [math, history, spanish]
    fs.rmdir('lunch');
    expect(fs.ls()).toEqual(['math', 'history', 'spanish']);

    // pwd == /school/homework
    expect(fs.pwd()).toBe('/school/homework');

    // cd .. ; mkdir cheatsheet ; ls == [homework, cheatsheet]
    fs.cd('..');
    fs.mkdir('cheatsheet');
    expect(fs.ls()).toEqual(['homework', 'cheatsheet']);

    // delete cheatsheet ; cd .. ; pwd == /
    fs.rmdir('cheatsheet');
    fs.cd('..');
    expect(fs.pwd()).toBe('/');
  });
});
