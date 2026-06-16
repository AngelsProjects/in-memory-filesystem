import { describe, expect, it } from 'vitest';
import {
  InvalidPathError,
  IsADirectoryError,
  NameCollisionError,
  NotADirectoryError,
  NotFoundError,
  RemoveRootError,
  NotAChildError,
} from '@core/errors';
import { toResponse } from '../../lib/server/error-response.js';

async function read(res: Response) {
  return { status: res.status, body: (await res.json()) as { error: { code: string } } };
}

describe('toResponse', () => {
  it('maps NotFoundError -> 404', async () => {
    const r = await read(toResponse(new NotFoundError('x')));
    expect(r.status).toBe(404);
    expect(r.body.error.code).toBe('NOT_FOUND');
  });
  it('maps InvalidPathError -> 400', async () => {
    expect((await read(toResponse(new InvalidPathError('x')))).status).toBe(400);
  });
  it('maps NameCollisionError -> 409', async () => {
    expect((await read(toResponse(new NameCollisionError('x')))).status).toBe(409);
  });
  it('maps IsADirectoryError -> 409', async () => {
    expect((await read(toResponse(new IsADirectoryError('x')))).status).toBe(409);
  });
  it('maps NotADirectoryError -> 409', async () => {
    expect((await read(toResponse(new NotADirectoryError('x')))).status).toBe(409);
  });
  it('maps NotAChildError -> 409', async () => {
    expect((await read(toResponse(new NotAChildError('x')))).status).toBe(409);
  });
  it('maps RemoveRootError -> 409', async () => {
    expect((await read(toResponse(new RemoveRootError()))).status).toBe(409);
  });
  it('maps unknown error -> 500 INTERNAL', async () => {
    const r = await read(toResponse(new Error('boom')));
    expect(r.status).toBe(500);
    expect(r.body.error.code).toBe('INTERNAL');
  });
});
