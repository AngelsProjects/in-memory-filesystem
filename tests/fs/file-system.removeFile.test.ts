import { describe, expect, it } from 'vitest';
import { FileSystem } from '../../src/fs/file-system';
import { IsADirectoryError, NotFoundError } from '../../src/fs/errors';

describe('FileSystem.removeFile', () => {
  it('removes an existing file from its directory', () => {
    const fs = new FileSystem();
    fs.createFile(fs.root, 'a.txt');
    fs.removeFile(fs.root, 'a.txt');
    expect(fs.list(fs.root)).not.toContain('a.txt');
  });

  it('throws NotFoundError when the file is missing', () => {
    const fs = new FileSystem();
    expect(() => { fs.removeFile(fs.root, 'missing.txt'); }).toThrow(NotFoundError);
  });

  it('throws IsADirectoryError when the target is a directory', () => {
    const fs = new FileSystem();
    fs.makeDirectory(fs.root, 'dir');
    expect(() => { fs.removeFile(fs.root, 'dir'); }).toThrow(IsADirectoryError);
  });
});
