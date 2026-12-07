import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import n from 'eslint-plugin-n';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// One config for the whole repository. Rules shared by every app go in the
// base blocks; rules for a single app go in a block limited with `files`.
// Per-app blocks below: React + JSX accessibility for the game and the panel,
// Node for the API.
export default defineConfig(
  globalIgnores(['**/dist/**', '**/coverage/**', '**/generated/**']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    // Default for shared code and tooling files (vite.config.ts and the like).
    languageOptions: { globals: globals.node },
  },
  {
    // React apps: game and admin panel. Browser globals, the Rules of Hooks and
    // the JSX accessibility rules (also run in the pre-commit hook and in CI).
    files: ['apps/game/**/*.{ts,tsx}', 'apps/admin/**/*.{ts,tsx}'],
    extends: [
      jsxA11y.flatConfigs.recommended,
      reactHooks.configs.flat.recommended,
    ],
    languageOptions: { globals: globals.browser },
  },
  {
    // API: Node rules.
    files: ['apps/api/**/*.ts'],
    extends: [n.configs['flat/recommended-module']],
    languageOptions: { globals: globals.node },
    rules: {
      // The TypeScript compiler already checks imports, and workspace packages
      // (@pss/shared) are only resolvable here after they have been built.
      'n/no-missing-import': 'off',
      'n/no-missing-require': 'off',
    },
  },
  // Must stay last: turns off ESLint rules that would fight with Prettier.
  prettier,
);
