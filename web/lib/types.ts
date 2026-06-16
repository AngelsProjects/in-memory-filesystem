import type { FileSystemErrorCode } from '@core/errors';

/** A single directory entry as reported by `ls`. */
export interface Entry {
  readonly name: string;
  readonly kind: 'file' | 'dir';
}

export interface LsResponse {
  readonly entries: Entry[];
}
export interface ReadResponse {
  readonly content: string;
}
export interface FindResponse {
  readonly matches: string[];
}
export interface OkResponse {
  readonly ok: true;
}

/** Error envelope returned by every endpoint on failure. */
export interface ApiErrorBody {
  readonly error: {
    readonly code: FileSystemErrorCode | 'VALIDATION' | 'INTERNAL';
    readonly message: string;
  };
}
