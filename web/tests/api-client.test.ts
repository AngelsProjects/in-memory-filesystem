import { afterEach, describe, expect, it, vi } from 'vitest';
import { fsApi, FsApiError } from '../lib/api-client';

afterEach(() => vi.restoreAllMocks());

function mockFetch(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        Promise.resolve(
          new Response(JSON.stringify(body), {
            status,
            headers: { 'content-type': 'application/json' },
          }),
        ),
    ),
  );
}

describe('fsApi client', () => {
  it('ls returns typed entries', async () => {
    mockFetch(200, { entries: [{ name: 'a', kind: 'dir' }] });
    const out = await fsApi.ls('/');
    expect(out.entries[0]?.kind).toBe('dir');
  });

  it('throws FsApiError carrying code + status on non-2xx', async () => {
    mockFetch(409, { error: { code: 'NAME_COLLISION', message: 'x' } });
    await expect(fsApi.mkdir('/dup')).rejects.toMatchObject({ code: 'NAME_COLLISION', status: 409 });
    mockFetch(409, { error: { code: 'NAME_COLLISION', message: 'x' } });
    await expect(fsApi.mkdir('/dup')).rejects.toBeInstanceOf(FsApiError);
  });
});
