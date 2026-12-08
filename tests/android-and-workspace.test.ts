import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { expoSecureStoreAdapter } from '../apps/android/src/lib/secure-storage';
import { getAndroidEnv } from '../apps/android/src/config/env';
import { mockSecureStoreMemory } from './mocks/expo-secure-store';

describe('Android Foundation & Workspace Security', () => {
  it('stores and retrieves large sessions across SecureStore chunks safely', async () => {
    mockSecureStoreMemory.clear();
    const largeSession = 'x'.repeat(4500);

    await expoSecureStoreAdapter.setItem('sb-session', largeSession);
    const restored = await expoSecureStoreAdapter.getItem('sb-session');
    expect(restored).toBe(largeSession);
    expect(mockSecureStoreMemory.get('sb-session__chunk_count')).toBe('3');

    await expoSecureStoreAdapter.removeItem('sb-session');
    expect(await expoSecureStoreAdapter.getItem('sb-session')).toBeNull();
    expect(mockSecureStoreMemory.size).toBe(0);
  });

  it('validates Expo public env without requiring server secrets', () => {
    const prevUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const prevAnon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    const prevApi = process.env.EXPO_PUBLIC_API_URL;

    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://demo-project.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'expo-anon-key';
    process.env.EXPO_PUBLIC_API_URL = 'http://localhost:3000';

    try {
      const result = getAndroidEnv();
      expect(result.configured).toBe(true);
    } finally {
      process.env.EXPO_PUBLIC_SUPABASE_URL = prevUrl;
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
      process.env.EXPO_PUBLIC_API_URL = prevApi;
    }
  });

  it('configures Android package com.civiclens.app and never references server secrets in mobile code', () => {
    const appJson = JSON.parse(fs.readFileSync(path.resolve('apps/android/app.json'), 'utf8')) as {
      expo: { name: string; android: { package: string } };
    };

    expect(appJson.expo.name).toBe('CivicLens');
    expect(appJson.expo.android.package).toBe('com.civiclens.app');

    const androidFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== '.expo') {
          walk(full);
        } else if (entry.isFile() && /\.(ts|tsx|js|json)$/.test(entry.name)) {
          androidFiles.push(full);
        }
      }
    };
    walk(path.resolve('apps/android'));

    for (const file of androidFiles) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
      expect(content).not.toContain('GEMINI_API_KEY');
      expect(content).not.toContain('@civiclens/shared/supabase-server');
      expect(content).not.toContain('@civiclens/shared/ai');
    }
  });

  it('contains valid monorepo workspace and Turborepo configuration', () => {
    const workspaceYaml = fs.readFileSync(path.resolve('pnpm-workspace.yaml'), 'utf8');
    expect(workspaceYaml).toContain('apps/*');
    expect(workspaceYaml).toContain('packages/*');

    const turboJson = JSON.parse(fs.readFileSync(path.resolve('turbo.json'), 'utf8')) as {
      tasks: Record<string, unknown>;
    };
    expect(turboJson.tasks).toHaveProperty('build');
    expect(turboJson.tasks).toHaveProperty('lint');
    expect(turboJson.tasks).toHaveProperty('typecheck');
    expect(turboJson.tasks).toHaveProperty('test');
  });
});
