import { NextResponse } from 'next/server';
import type { DirectoryNode } from '@core/nodes';
import { RemoveRootError } from '@core/errors';
import { getFileSystem } from './fs-singleton.js';
import { parentAndLeaf } from './path-ops.js';
import { toResponse } from './error-response.js';
import type { Entry } from '../types.js';

/** Map a directory's children to typed entries (file/dir). */
function entriesOf(dir: DirectoryNode): Entry[] {
  const fs = getFileSystem();
  return fs.list(dir).map((name) => {
    const child = dir.getChild(name);
    return { name, kind: child !== undefined && child.isDirectory() ? 'dir' : 'file' };
  });
}

/** GET /api/fs/ls — list a directory's children with kind. */
export function handleLs(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    const dir = fs.resolveDirectory(fs.root, path);
    return NextResponse.json({ entries: entriesOf(dir) });
  } catch (err) {
    return toResponse(err);
  }
}

/** GET /api/fs/read — read a file's content. */
export function handleRead(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    return NextResponse.json({ content: fs.readFile(dir, leaf) });
  } catch (err) {
    return toResponse(err);
  }
}

/** GET /api/fs/find — exact-name search in a subtree. */
export function handleFind(path: string, name: string): NextResponse {
  try {
    const fs = getFileSystem();
    const dir = fs.resolveDirectory(fs.root, path);
    return NextResponse.json({ matches: fs.find(dir, name) });
  } catch (err) {
    return toResponse(err);
  }
}

/** POST /api/fs/mkdir — create a directory at `path`. */
export function handleMkdir(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.makeDirectory(dir, leaf);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}

/** POST /api/fs/touch — create an empty file at `path`. */
export function handleTouch(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.createFile(dir, leaf);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}

/** POST /api/fs/write — replace a file's content. */
export function handleWrite(path: string, content: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.writeFile(dir, leaf, content);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}

/** POST /api/fs/mv — rename a file to a plain `destination` name in place. */
export function handleMv(path: string, destination: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.move(dir, leaf, destination);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}

/** DELETE /api/fs/rmdir — remove a directory at `path`. */
export function handleRmdir(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    // parentAndLeaf would throw InvalidPathError(400) for "/"; root removal is 409.
    if (path === '/') return toResponse(new RemoveRootError());
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.removeDirectory(dir, leaf);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}

/** DELETE /api/fs/rm — remove a file at `path`. */
export function handleRm(path: string): NextResponse {
  try {
    const fs = getFileSystem();
    const { dir, leaf } = parentAndLeaf(fs, path);
    fs.removeFile(dir, leaf);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toResponse(err);
  }
}
