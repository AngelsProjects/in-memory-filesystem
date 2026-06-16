import { type FullConfig } from '@playwright/test';

/** Reset the in-memory filesystem to its seeded state before the test suite runs. */
export default async function globalSetup(_config: FullConfig): Promise<void> {
  const res = await fetch('http://localhost:3001/api/fs/reset', { method: 'POST' });
  if (!res.ok) {
    throw new Error(`FS reset failed: ${res.status} ${await res.text()}`);
  }
}
