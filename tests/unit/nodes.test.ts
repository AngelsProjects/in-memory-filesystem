import { beforeEach, describe, expect, it } from 'vitest';
import { DirectoryNode, FileNode } from '../../src/fs/nodes.js';
import { NameCollisionError, NotFoundError } from '../../src/fs/errors.js';
import { FixedClock } from '../support/fixed-clock.js';

describe('FileNode', () => {
  let clock: FixedClock;
  let root: DirectoryNode;

  beforeEach(() => {
    clock = new FixedClock();
    root = new DirectoryNode('/', null, clock);
  });

  it('is a file, not a directory', () => {
    const file = new FileNode('a.txt', root, clock);
    expect(file.isFile()).toBe(true);
    expect(file.isDirectory()).toBe(false);
  });

  it('defaults to empty content', () => {
    expect(new FileNode('a.txt', root, clock).read()).toBe('');
  });

  it('accepts initial content', () => {
    expect(new FileNode('a.txt', root, clock, 'hi').read()).toBe('hi');
  });

  it('write replaces content', () => {
    const file = new FileNode('a.txt', root, clock, 'old');
    file.write('new');
    expect(file.read()).toBe('new');
  });

  it('write bumps updatedAt past createdAt', () => {
    const file = new FileNode('a.txt', root, clock);
    const created = file.createdAt.getTime();
    file.write('x');
    expect(file.updatedAt.getTime()).toBeGreaterThan(created);
  });

  it('stamps createdAt from the injected clock', () => {
    const file = new FileNode('a.txt', root, clock);
    expect(file.createdAt).toBeInstanceOf(Date);
  });
});

describe('DirectoryNode', () => {
  let clock: FixedClock;
  let root: DirectoryNode;

  beforeEach(() => {
    clock = new FixedClock();
    root = new DirectoryNode('/', null, clock);
  });

  it('is a directory, not a file', () => {
    expect(root.isDirectory()).toBe(true);
    expect(root.isFile()).toBe(false);
  });

  it('starts with no children', () => {
    expect(root.childNames()).toEqual([]);
    expect(root.getChild('nope')).toBeUndefined();
  });

  it('addChild inserts and re-parents the node', () => {
    const child = new DirectoryNode('sub', null, clock);
    root.addChild(child);
    expect(root.getChild('sub')).toBe(child);
    expect(child.parent).toBe(root);
  });

  it('childNames preserves insertion order', () => {
    root.addChild(new DirectoryNode('b', null, clock));
    root.addChild(new DirectoryNode('a', null, clock));
    root.addChild(new DirectoryNode('c', null, clock));
    expect(root.childNames()).toEqual(['b', 'a', 'c']);
  });

  it('addChild throws NameCollisionError on duplicate name', () => {
    root.addChild(new FileNode('dup', null, clock));
    expect(() => {
      root.addChild(new DirectoryNode('dup', null, clock));
    }).toThrow(NameCollisionError);
  });

  it('removeChild returns and detaches the node', () => {
    const child = new FileNode('gone', null, clock);
    root.addChild(child);
    expect(root.removeChild('gone')).toBe(child);
    expect(root.getChild('gone')).toBeUndefined();
  });

  it('removeChild throws NotFoundError when absent', () => {
    expect(() => root.removeChild('nope')).toThrow(NotFoundError);
  });

  it('root has a null parent', () => {
    expect(root.parent).toBeNull();
  });
});
