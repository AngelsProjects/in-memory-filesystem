import { beforeEach, describe, expect, it } from 'vitest';
import * as h from '../../lib/server/handlers.js';

async function body<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

// Each test uses a unique path so the shared singleton stays isolated across tests.
describe('handlers', () => {
  let n = 0;
  beforeEach(() => {
    n += 1;
  });

  it('ls returns entries with kind', async () => {
    const res = h.handleLs('/school');
    expect(res.status).toBe(200);
    const b = await body<{ entries: { name: string; kind: string }[] }>(res);
    expect(b.entries).toEqual(
      expect.arrayContaining([
        { name: 'homework', kind: 'dir' },
        { name: 'notes.txt', kind: 'file' },
      ]),
    );
  });

  it('ls on a missing path -> 404', () => {
    expect(h.handleLs('/nope').status).toBe(404);
  });

  it('mkdir then ls shows the new dir', async () => {
    const name = `d${n}`;
    expect(h.handleMkdir(`/${name}`).status).toBe(200);
    const b = await body<{ entries: { name: string }[] }>(h.handleLs('/'));
    expect(b.entries.map((e) => e.name)).toContain(name);
  });

  it('mkdir collision -> 409', () => {
    h.handleMkdir('/dup-dir');
    expect(h.handleMkdir('/dup-dir').status).toBe(409);
  });

  it('mkdir invalid name -> 400', () => {
    // Parent resolves to root, leaf "." is a reserved name -> InvalidPathError -> 400.
    expect(h.handleMkdir('/.').status).toBe(400);
  });

  it('touch + write + read round-trips content', async () => {
    const p = `/file${n}.txt`;
    expect(h.handleTouch(p).status).toBe(200);
    expect(h.handleWrite(p, 'hello').status).toBe(200);
    const b = await body<{ content: string }>(h.handleRead(p));
    expect(b.content).toBe('hello');
  });

  it('read on a directory -> 409', () => {
    expect(h.handleRead('/school').status).toBe(409);
  });

  it('mv renames a file', async () => {
    const p = `/mv${n}.txt`;
    h.handleTouch(p);
    expect(h.handleMv(p, `renamed${n}.txt`).status).toBe(200);
    const b = await body<{ entries: { name: string }[] }>(h.handleLs('/'));
    expect(b.entries.map((e) => e.name)).toContain(`renamed${n}.txt`);
  });

  it('rmdir removes an empty dir; rmdir root -> 409', () => {
    h.handleMkdir(`/rmd${n}`);
    expect(h.handleRmdir(`/rmd${n}`).status).toBe(200);
    expect(h.handleRmdir('/').status).toBe(409);
  });

  it('rm removes a file; rm on a dir -> 409', () => {
    const p = `/rmf${n}.txt`;
    h.handleTouch(p);
    expect(h.handleRm(p).status).toBe(200);
    expect(h.handleRm('/school').status).toBe(409);
  });

  it('find returns 2 matches for math.txt from root', async () => {
    const b = await body<{ matches: string[] }>(h.handleFind('/', 'math.txt'));
    expect(b.matches).toHaveLength(2);
  });
});
