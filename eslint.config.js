import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'node_modules',
      'coverage',
      'dist',
      'web/.next',
      'eslint.config.js',
      'web/eslint.config.js',
      'vitest.config.ts',
      'web/vitest.config.ts',
    ],
  },
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportDefaultDeclaration',
          message: 'Named exports only — no default exports.',
        },
      ],
    },
  },
  {
    // Next.js, Playwright, and Vitest config files require default exports by framework convention.
    files: [
      'web/app/**/*.tsx',
      'web/app/**/*.ts',
      'web/next.config.ts',
      'web/playwright.config.ts',
      'web/e2e/global-setup.ts',
    ],
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
);
