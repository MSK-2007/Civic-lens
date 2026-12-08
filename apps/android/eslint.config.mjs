import baseConfig from '../../tooling/eslint/base.mjs';

export default [
  ...baseConfig,
  {
    ignores: ['.expo/**', 'android/**', 'ios/**', 'dist/**'],
  },
];
