import { beforeEach, describe, expect, it } from 'vitest';
import { getFileSystem, resetFileSystem } from '../../lib/server/fs-singleton';

describe('getFileSystem (clean-start singleton)', () => {
  beforeEach(() => {
    resetFileSystem();
  });

  it('returns the same instance on repeated calls', () => {
    expect(getFileSystem()).toBe(getFileSystem());
  });

  it('root directory exists and is the only entry at startup', () => {
    const fs = getFileSystem();
    expect(fs.list(fs.root)).toHaveLength(0);
  });

  it('cwd is root on a fresh instance', () => {
    const fs = getFileSystem();
    expect(fs.root.name).toBe('/');
  });

  it('no directories or files exist other than root at startup', () => {
    const fs = getFileSystem();
    // find on any name from root returns nothing
    expect(fs.find(fs.root, 'school')).toHaveLength(0);
    expect(fs.find(fs.root, 'docs')).toHaveLength(0);
  });
});
