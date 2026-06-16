import { describe, expect, it } from 'vitest';
import { breadcrumbs, joinPath, parentOf } from '../lib/path-display.js';

describe('path-display', () => {
  it('breadcrumbs("/") -> [{name:"/",path:"/"}]', () => {
    expect(breadcrumbs('/')).toEqual([{ name: '/', path: '/' }]);
  });
  it('breadcrumbs("/school/homework") -> root + each segment', () => {
    expect(breadcrumbs('/school/homework')).toEqual([
      { name: '/', path: '/' },
      { name: 'school', path: '/school' },
      { name: 'homework', path: '/school/homework' },
    ]);
  });
  it('joinPath("/", "x") -> "/x"; joinPath("/a", "b") -> "/a/b"', () => {
    expect(joinPath('/', 'x')).toBe('/x');
    expect(joinPath('/a', 'b')).toBe('/a/b');
  });
  it('parentOf("/a/b") -> "/a"; parentOf("/a") -> "/"; parentOf("/") -> "/"', () => {
    expect(parentOf('/a/b')).toBe('/a');
    expect(parentOf('/a')).toBe('/');
    expect(parentOf('/')).toBe('/');
  });
});
