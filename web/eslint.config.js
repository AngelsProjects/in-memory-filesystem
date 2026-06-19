import next from 'eslint-config-next';
import tseslint from 'typescript-eslint';

const config = [
  ...next,
  {
    // Mirror the core's strict bans (see ../eslint.config.js): no `any`, no
    // non-null assertions. The web layer is held to the same type-safety bar.
    files: ['**/*.ts', '**/*.tsx'],
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },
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

export default config;
