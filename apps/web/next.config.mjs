import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { loadRootEnv } = require('../../tooling/scripts/load-root-env.cjs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
loadRootEnv(path.resolve(__dirname, '../..'));

/** @type {import('next').NextConfig} */
const NOINDEX_HEADER = [
  {
    key: 'X-Robots-Tag',
    value: 'noindex, nofollow, noarchive',
  },
];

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
  async headers() {
    return [
      { source: '/api/:path*', headers: NOINDEX_HEADER },
      { source: '/auth/:path*', headers: NOINDEX_HEADER },
      { source: '/login', headers: NOINDEX_HEADER },
      { source: '/register', headers: NOINDEX_HEADER },
      { source: '/forgot-password', headers: NOINDEX_HEADER },
      { source: '/reset-password', headers: NOINDEX_HEADER },
      { source: '/verify-email', headers: NOINDEX_HEADER },
      { source: '/citizen/:path*', headers: NOINDEX_HEADER },
      { source: '/dashboard/:path*', headers: NOINDEX_HEADER },
      { source: '/admin/:path*', headers: NOINDEX_HEADER },
      { source: '/profile', headers: NOINDEX_HEADER },
      { source: '/settings', headers: NOINDEX_HEADER },
    ];
  },
};

export default nextConfig;
