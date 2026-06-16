import { NextResponse } from 'next/server';
import { resetFileSystem } from '@/lib/server/fs-singleton';

/**
 * POST /api/fs/reset — Re-seed the in-memory filesystem to its initial state.
 *
 * Only available outside production. Used by E2E test global setup to ensure
 * each test suite starts with a predictable tree.
 */
export function POST(): NextResponse {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Not available' } }, { status: 403 });
  }
  resetFileSystem();
  return NextResponse.json({ ok: true });
}
