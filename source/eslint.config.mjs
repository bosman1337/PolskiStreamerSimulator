import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// One config for the whole repository. Rules shared by every app go in the
// base blocks; rules for a single app go in a block limited with `files`,
// for example `files: ['apps/api/**']`.
export default defineConfig(
  globalIgnores(['**/dist/**', '**/coverage/**']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
  },
  // Must stay last: turns off ESLint rules that would fight with Prettier.
  prettier,
);
