// ESLint flat config. Browser-extension code (src/) runs in Chrome with the
// `chrome` global; tooling (scripts/, tests/) runs in Node.
import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

export default [
  { ignores: ['dist/', 'dist-e2e/', 'release/', 'docs/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, chrome: 'readonly', __SHADOW_MODE__: 'readonly' },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-eval': 'error',
      // innerHTML is only allowed for static, compile-time SVG/CSS strings; see src/content/overlay/dom.js.
      'no-restricted-properties': [
        'error',
        { object: 'document', property: 'write', message: 'Never use document.write.' },
      ],
      'prefer-const': 'error',
    },
  },
  {
    files: ['scripts/**/*.mjs', 'tests/**/*.js', '*.config.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser, chrome: 'readonly' },
    },
  },
  {
    // Playwright fixtures must destructure their dependencies, even when there are none.
    files: ['tests/e2e/**/*.js'],
    rules: { 'no-empty-pattern': 'off' },
  },
  prettier,
];
