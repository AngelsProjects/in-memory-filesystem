import next from 'eslint-config-next';

export default [
  ...next(),
  {
    // Next.js pages/layouts, config files, and test runners require default exports.
    files: [
      'app/**/*.tsx',
      'app/**/*.ts',
      'next.config.ts',
      'playwright.config.ts',
      'vitest.config.ts',
      'e2e/global-setup.ts',
    ],
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
];
