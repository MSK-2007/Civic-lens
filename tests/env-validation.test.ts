import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EnvValidationError,
  requireServerEnv,
  validateExpoEnv,
  validatePublicWebEnv,
  validateServerEnv,
} from '@civiclens/validation';
import { loadRootEnv } from '../tooling/scripts/load-root-env.cjs';

describe('Environment Validation & Centralized Root Loading', () => {
  it('accepts valid public web, server, and expo environment configs', () => {
    const publicRes = validatePublicWebEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-valid-token',
      NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
    });
    expect(publicRes.success).toBe(true);

    const serverRes = validateServerEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-valid-token',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-secret-value',
      NEXT_PUBLIC_APP_URL: 'https://civiclens.vercel.app',
    });
    expect(serverRes.success).toBe(true);

    const expoRes = validateExpoEnv({
      EXPO_PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-valid-token',
      EXPO_PUBLIC_API_URL: 'https://civiclens.vercel.app',
    });
    expect(expoRes.success).toBe(true);
  });

  it('rejects missing, placeholder, and insecure URLs without leaking secrets', () => {
    const invalidRes = validateServerEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://your-project-ref.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'your-supabase-anon-key',
      SUPABASE_SERVICE_ROLE_KEY: '',
    });
    expect(invalidRes.success).toBe(false);
    if (!invalidRes.success) {
      expect(invalidRes.issues.map((i) => i.key)).toContain('NEXT_PUBLIC_SUPABASE_URL');
    }

    const publishableAsServiceRes = validateServerEnv({
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_demo_key',
      SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_demo_key',
    });
    expect(publishableAsServiceRes.success).toBe(false);
    if (!publishableAsServiceRes.success) {
      expect(publishableAsServiceRes.issues.map((i) => i.key)).toContain(
        'SUPABASE_SERVICE_ROLE_KEY',
      );
    }

    let thrown: unknown;
    try {
      requireServerEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'valid-anon-key',
        SUPABASE_SERVICE_ROLE_KEY: 'your-supabase-service-role-key',
      });
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(EnvValidationError);
    const message = (thrown as Error).message;
    expect(message).toContain('SUPABASE_SERVICE_ROLE_KEY');
    expect(message).not.toContain('valid-anon-key');
  });

  it('loads variables from the single root .env without overriding existing env values and keeps app folders free of duplicate .env files', () => {
    const repoRoot = path.resolve('.');
    expect(fs.existsSync(path.join(repoRoot, '.env.example'))).toBe(true);
    expect(fs.existsSync(path.join(repoRoot, '.env'))).toBe(true);

    for (const appDir of ['apps/web', 'apps/android']) {
      const entries = fs.readdirSync(path.join(repoRoot, appDir));
      const envEntries = entries.filter((name) => name === '.env' || name.startsWith('.env.'));
      expect(envEntries).toEqual([]);
    }

    const tempKey = 'CIVICLENS_ROOT_ENV_TEST_KEY';
    const prevVal = process.env[tempKey];
    process.env[tempKey] = 'already-set';
    try {
      const res = loadRootEnv(repoRoot);
      expect(res.loaded).toBe(true);
      expect(process.env[tempKey]).toBe('already-set');
    } finally {
      if (prevVal === undefined) {
        delete process.env[tempKey];
      } else {
        process.env[tempKey] = prevVal;
      }
    }
  });
});
