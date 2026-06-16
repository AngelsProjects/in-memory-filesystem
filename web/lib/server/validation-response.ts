import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';

/** Render a zod failure as a 400 with the `VALIDATION` code. */
export function validationResponse(error: ZodError): NextResponse {
  return NextResponse.json(
    { error: { code: 'VALIDATION', message: error.issues[0]?.message ?? 'Invalid input' } },
    { status: 400 },
  );
}
