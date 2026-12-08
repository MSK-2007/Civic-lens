import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { loadRootEnv } = require('../../tooling/scripts/load-root-env.cjs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
loadRootEnv(path.resolve(__dirname, '../..'));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    '@civiclens/api-client',
    '@civiclens/business-logic',
    '@civiclens/design-system',
    '@civiclens/shared',
    '@civiclens/types',
    '@civiclens/validation',
  ],
};

export default nextConfig;
