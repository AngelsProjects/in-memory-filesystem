import { beforeEach, describe, expect, it } from 'vitest';
import { resetFileSystem } from '../../lib/server/fs-singleton';
import * as h from '../../lib/server/handlers';

async function body<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

describe('handlers', () => {
  let n = 0;

  beforeEach(() => {
    n += 1;
    resetFileSystem();
  });

  it('ls returns entries with kind after mkdir', async () => {
    h.handleMkdir('/mydir');
    h.handleTouch('/mydir/notes.txt');
    const res = h.handleLs('/mydir');
    expect(res.status).toBe(200);
    const b = await body<{ entries: { name: string; kind: string }[] }>(res);
    expect(b.entries).toEqual(
      expect.arrayContaining([{ name: 'notes.txt', kind: 'file' }]),
    );
  });

  it('ls on a missing path -> 404', () => {
    expect(h.handleLs('/nope').status).toBe(404);
  });

  it('mkdir then ls shows the new dir', async () => {
    const name = `d${String(n)}`;
    expect(h.handleMkdir(`/${name}`).status).toBe(200);
    const b = await body<{ entries: { name: string }[] }>(h.handleLs('/'));
    expect(b.entries.map((e) => e.name)).toContain(name);
  });

  it('mkdir collision -> 409', () => {
    h.handleMkdir('/dup-dir');
    expect(h.handleMkdir('/dup-dir').status).toBe(409);
  });

  it('mkdir invalid name -> 400', () => {
    expect(h.handleMkdir('/.').status).toBe(400);
  });

  it('touch + write + read round-trips content', async () => {
    const p = `/file${String(n)}.txt`;
    expect(h.handleTouch(p).status).toBe(200);
    expect(h.handleWrite(p, 'hello').status).toBe(200);
    const b = await body<{ content: string }>(h.handleRead(p));
    expect(b.content).toBe('hello');
  });

  it('read on a directory -> 409', () => {
    h.handleMkdir('/adir');
    expect(h.handleRead('/adir').status).toBe(409);
  });

  it('mv renames a file', async () => {
    const ns = String(n);
    const p = `/mv${ns}.txt`;
    h.handleTouch(p);
    expect(h.handleMv(p, `renamed${ns}.txt`).status).toBe(200);
    const b = await body<{ entries: { name: string }[] }>(h.handleLs('/'));
    expect(b.entries.map((e) => e.name)).toContain(`renamed${ns}.txt`);
  });

  it('rmdir removes an empty dir; rmdir root -> 409', () => {
    const ns = String(n);
    h.handleMkdir(`/rmd${ns}`);
    expect(h.handleRmdir(`/rmd${ns}`).status).toBe(200);
    expect(h.handleRmdir('/').status).toBe(409);
  });

  it('rm removes a file; rm on a dir -> 409', () => {
    const p = `/rmf${String(n)}.txt`;
    h.handleTouch(p);
    expect(h.handleRm(p).status).toBe(200);
    h.handleMkdir('/somedir');
    expect(h.handleRm('/somedir').status).toBe(409);
  });

  it('find returns matches for a name from root', async () => {
    h.handleMkdir('/a');
    h.handleMkdir('/b');
    h.handleTouch('/a/target.txt');
    h.handleTouch('/b/target.txt');
    const b = await body<{ matches: string[] }>(h.handleFind('/', 'target.txt'));
    expect(b.matches).toHaveLength(2);
  });
});
