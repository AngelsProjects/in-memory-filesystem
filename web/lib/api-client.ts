import type {
  ApiErrorBody,
  Entry,
  FindResponse,
  LsResponse,
  OkResponse,
  ReadResponse,
} from './types.js';

/** Error thrown by the client on any non-2xx API response. Branch on `code`. */
export class FsApiError extends Error {
  public constructor(
    public readonly code: ApiErrorBody['error']['code'],
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'FsApiError';
  }
}

async function unwrap<T>(res: Response): Promise<T> {
  if (res.ok) return (await res.json()) as T;
  let code: ApiErrorBody['error']['code'] = 'INTERNAL';
  let message = res.statusText;
  try {
    const body = (await res.json()) as ApiErrorBody;
    code = body.error.code;
    message = body.error.message;
  } catch {
    // non-JSON error body; keep defaults
  }
  throw new FsApiError(code, res.status, message);
}

const json = { 'content-type': 'application/json' } as const;
const q = (params: Record<string, string>): string => new URLSearchParams(params).toString();

/** Typed client for the `/api/fs` Route Handlers. One method per endpoint. */
export const fsApi = {
  ls: (path: string): Promise<LsResponse> =>
    fetch(`/api/fs/ls?${q({ path })}`).then((r) => unwrap<LsResponse>(r)),
  read: (path: string): Promise<ReadResponse> =>
    fetch(`/api/fs/read?${q({ path })}`).then((r) => unwrap<ReadResponse>(r)),
  find: (path: string, name: string): Promise<FindResponse> =>
    fetch(`/api/fs/find?${q({ path, name })}`).then((r) => unwrap<FindResponse>(r)),
  mkdir: (path: string): Promise<OkResponse> =>
    fetch('/api/fs/mkdir', { method: 'POST', headers: json, body: JSON.stringify({ path }) }).then(
      (r) => unwrap<OkResponse>(r),
    ),
  touch: (path: string): Promise<OkResponse> =>
    fetch('/api/fs/touch', { method: 'POST', headers: json, body: JSON.stringify({ path }) }).then(
      (r) => unwrap<OkResponse>(r),
    ),
  write: (path: string, content: string): Promise<OkResponse> =>
    fetch('/api/fs/write', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ path, content }),
    }).then((r) => unwrap<OkResponse>(r)),
  mv: (path: string, destination: string): Promise<OkResponse> =>
    fetch('/api/fs/mv', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ path, destination }),
    }).then((r) => unwrap<OkResponse>(r)),
  rmdir: (path: string): Promise<OkResponse> =>
    fetch(`/api/fs/rmdir?${q({ path })}`, { method: 'DELETE' }).then((r) => unwrap<OkResponse>(r)),
  rm: (path: string): Promise<OkResponse> =>
    fetch(`/api/fs/rm?${q({ path })}`, { method: 'DELETE' }).then((r) => unwrap<OkResponse>(r)),
};

export type { Entry };
