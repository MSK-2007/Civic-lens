import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requirePublicWebEnv } from '@civiclens/validation';
import type { Database, Json } from './database.types.js';

export type { Database, Json };
export type BrowserSupabaseClient = SupabaseClient<Database>;

export interface BrowserSupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

const browserSafeFetch: typeof fetch = (...args) => globalThis.fetch(...args);

export function createBrowserSupabaseClient(config?: BrowserSupabaseConfig): BrowserSupabaseClient {
  if (config) {
    return createBrowserClient<Database>(config.supabaseUrl, config.supabaseAnonKey, {
      global: {
        fetch: browserSafeFetch,
      },
    });
  }

  const env = requirePublicWebEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });

  return createBrowserClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      global: {
        fetch: browserSafeFetch,
      },
    },
  );
}
