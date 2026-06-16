import type { NextConfig } from 'next';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // Core FS modules live in ../src; anchor file tracing at the repo root so the
  // server bundle can include them.
  outputFileTracingRoot: join(here, '..'),
};

export default nextConfig;
