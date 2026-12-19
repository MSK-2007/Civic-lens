import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { loadRootEnv } from './tooling/scripts/load-root-env.cjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
loadRootEnv(__dirname);

export default defineConfig({
  plugins: [react()],
  define: {
    __DEV__: true,
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/setup.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'apps/web/src'),
      '@civiclens/types': path.resolve(__dirname, 'packages/types/src/index.ts'),
      '@civiclens/validation': path.resolve(__dirname, 'packages/validation/src/index.ts'),
      '@civiclens/business-logic': path.resolve(__dirname, 'packages/business-logic/src/index.ts'),
      '@civiclens/design-system': path.resolve(__dirname, 'packages/design-system/src/index.ts'),
      '@civiclens/api-client': path.resolve(__dirname, 'packages/api-client/src/index.ts'),
      '@civiclens/shared/supabase-browser': path.resolve(
        __dirname,
        'packages/shared/src/supabase/browser.ts',
      ),
      '@civiclens/shared/supabase-server': path.resolve(
        __dirname,
        'packages/shared/src/supabase/server.ts',
      ),
      '@civiclens/shared/supabase-native': path.resolve(
        __dirname,
        'packages/shared/src/supabase/native.ts',
      ),
      '@civiclens/shared/ai': path.resolve(__dirname, 'packages/shared/src/ai/index.ts'),
      '@civiclens/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
      'next/server': path.resolve(__dirname, 'apps/web/node_modules/next/server.js'),
      'next/headers': path.resolve(__dirname, 'apps/web/node_modules/next/headers.js'),
      'next/navigation': path.resolve(__dirname, 'apps/web/node_modules/next/navigation.js'),
      'expo-secure-store': path.resolve(__dirname, 'tests/mocks/expo-secure-store.ts'),
    },
  },
});
