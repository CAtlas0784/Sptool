import js from '@eslint/js';
import hooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { files: ['scripts/**'], languageOptions: { globals: { process: 'readonly' } } },
  { ignores: ['.images', '.vercel', 'dist', 'public', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  tseslint.configs.strict,
  hooks.configs.flat.recommended,
);
