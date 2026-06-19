import { beforeEach, describe, expect, it } from 'vitest';
import { resetFileSystem } from '../../lib/server/fs-singleton';
import { POST as mkdir } from '../../app/api/fs/mkdir/route';
import { POST as mv } from '../../app/api/fs/mv/route';
import { GET as ls } from '../../app/api/fs/ls/route';

function jsonReq(url: string, bodyObj: unknown): Request {
  return new Request(url, {
    method: 'POST',
    body: JSON.stringify(bodyObj),
    headers: { 'content-type': 'application/json' },
  });
}

describe('route wrappers', () => {
  beforeEach(() => {
    resetFileSystem();
  });

  it('mkdir with missing path -> 400 VALIDATION', async () => {
    const res = await mkdir(jsonReq('http://x/api/fs/mkdir', {}));
    expect(res.status).toBe(400);
    const b = (await res.json()) as { error: { code: string } };
    expect(b.error.code).toBe('VALIDATION');
  });

  it('mv with slash in destination -> 400 VALIDATION', async () => {
    const res = await mv(jsonReq('http://x/api/fs/mv', { path: '/a.txt', destination: 'a/b' }));
    expect(res.status).toBe(400);
  });

  it('ls with no ?path -> 400 VALIDATION', () => {
    const res = ls(new Request('http://x/api/fs/ls'));
    expect(res.status).toBe(400);
  });

  it('ls with ?path=/ -> 200 (root always exists)', () => {
    const res = ls(new Request('http://x/api/fs/ls?path=/'));
    expect(res.status).toBe(200);
  });

  it('ls with ?path=/mydir -> 200 after mkdir', async () => {
    await mkdir(jsonReq('http://x/api/fs/mkdir', { path: '/mydir' }));
    const res = ls(new Request('http://x/api/fs/ls?path=/mydir'));
    expect(res.status).toBe(200);
  });
});
