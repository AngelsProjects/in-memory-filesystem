import { describe, expect, it } from 'vitest';
import { getFileSystem } from '../../lib/server/fs-singleton.js';

describe('getFileSystem (seeded singleton)', () => {
  it('returns the same instance on repeated calls', () => {
    expect(getFileSystem()).toBe(getFileSystem());
  });
  it('seeds /school/homework with math.txt and /school/notes.txt', () => {
    const fs = getFileSystem();
    const school = fs.resolveDirectory(fs.root, '/school');
    expect(fs.list(school)).toEqual(expect.arrayContaining(['homework', 'notes.txt']));
    const hw = fs.resolveDirectory(fs.root, '/school/homework');
    expect(fs.readFile(hw, 'math.txt').length).toBeGreaterThan(0);
    expect(fs.readFile(school, 'notes.txt').length).toBeGreaterThan(0);
  });
  it('seeds /docs/math.txt so find("math.txt") returns 2 results', () => {
    const fs = getFileSystem();
    expect(fs.find(fs.root, 'math.txt')).toHaveLength(2);
  });
});
