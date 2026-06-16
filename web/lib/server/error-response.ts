import { NextResponse } from 'next/server';
import { type FileSystemErrorCode } from '@core/errors';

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
 * Structural type guard for filesystem errors. Uses duck-typing on `code` and
 * `message` rather than `instanceof` to avoid false-negatives when Next.js's
 * webpack creates separate module-graph instances of the same class
 * (observed in dev mode with route-handler isolation).
 */
function isFsError(err: unknown): err is { code: FileSystemErrorCode; message: string } {
  if (typeof err !== 'object' || err === null || !('code' in err)) return false;
  const code = (err as Record<string, unknown>).code;
  return typeof code === 'string' && code in STATUS_BY_CODE;
}

/**
 * Map any thrown value to a JSON error Response. The ONLY place HTTP status
 * logic for filesystem errors lives.
 *
 * @param err A caught value (expected: a {@link FileSystemError} subclass).
 * @returns `{ error: { code, message } }` with the mapped status; unknown -> 500.
 */
export function toResponse(err: unknown): NextResponse {
  if (isFsError(err)) {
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
