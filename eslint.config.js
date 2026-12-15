import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

// Design rule from CLAUDE.md: colours and sizes come from tokens only.
// Token files are CSS, so ESLint never sees them; everything in src/ must pass.
const HEX = '/#[0-9a-fA-F]{3,8}\\b/';
const ARBITRARY = '/[a-z0-9]-\\[[^\\]]+\\]/';
const designRules = [
  { selector: `Literal[value=${HEX}]`, message: 'Raw colour. Use a token from src/styles/tokens.css.' },
  { selector: `TemplateElement[value.raw=${HEX}]`, message: 'Raw colour. Use a token from src/styles/tokens.css.' },
  { selector: `Literal[value=${ARBITRARY}]`, message: 'Arbitrary Tailwind value. Add a token instead.' },
  { selector: `TemplateElement[value.raw=${ARBITRARY}]`, message: 'Arbitrary Tailwind value. Add a token instead.' },
];

export default tseslint.config(
  { ignores: ['dist', 'out', 'release', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  reactHooks.configs.flat.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', ...designRules] },
  },
);
