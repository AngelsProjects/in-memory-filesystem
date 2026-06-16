import type { NextConfig } from 'next';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // Core FS modules live in ../src; anchor file tracing at the repo root so the
  // server bundle can include them.
  outputFileTracingRoot: join(here, '..'),
  // The Part-1 core uses NodeNext-style `./x.js` import specifiers that resolve
  // to `./x.ts` source. Teach the bundler to follow `.js` -> `.ts` so we can
  // import the core unchanged.
  experimental: {
    extensionAlias: {
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
    },
  },
  turbopack: {
    resolveExtensions: ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.json'],
  },
};

export default nextConfig;
