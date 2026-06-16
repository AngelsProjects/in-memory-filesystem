import { NextResponse } from 'next/server';
import { FileSystemError, type FileSystemErrorCode } from '@core/errors';

/** The single source of truth: FileSystem error code -> HTTP status. */
const STATUS_BY_CODE: Record<FileSystemErrorCode, number> = {
  NOT_FOUND: 404,
  INVALID_PATH: 400,
  NAME_COLLISION: 409,
  IS_A_DIRECTORY: 409,
  NOT_A_DIRECTORY: 409,
  NOT_A_CHILD: 409,
  REMOVE_ROOT: 409,
};

/**
 * Map any thrown value to a JSON error Response. The ONLY place HTTP status
 * logic for filesystem errors lives.
 *
 * @param err A caught value (expected: a {@link FileSystemError} subclass).
 * @returns `{ error: { code, message } }` with the mapped status; unknown -> 500.
 */
export function toResponse(err: unknown): NextResponse {
  if (err instanceof FileSystemError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message } },
      { status: STATUS_BY_CODE[err.code] },
    );
  }
  return NextResponse.json(
    { error: { code: 'INTERNAL', message: 'Internal server error' } },
    { status: 500 },
  );
}
