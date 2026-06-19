import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    // The root config lints the core (`src`, `tests`). The `web` package owns
    // its own linting (`web/eslint.config.js`) because it needs the Next.js /
    // React Hooks plugins; run it via `pnpm --filter web lint`. Ignore it here
    // so the two rule sets never collide over the same files.
    ignores: [
      'node_modules',
      'coverage',
      'dist',
      'web',
      'eslint.config.js',
      'vitest.config.ts',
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
);
