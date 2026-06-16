import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
  resolve: {
    alias: {
      // `@core/*` -> ../src/fs/* (mirrors tsconfig paths for Vitest).
      '@core': fileURLToPath(new URL('../src/fs', import.meta.url)),
      // `server-only` is a no-op outside the Next server bundle.
      'server-only': fileURLToPath(new URL('./tests/stubs/server-only.ts', import.meta.url)),
    },
  },
});
