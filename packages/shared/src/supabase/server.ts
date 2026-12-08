import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { requirePublicWebEnv, requireServerEnv } from '@civiclens/validation';
import type { Database, Json } from './database.types.js';

export type { Database, Json };
export type ServerSupabaseClient = SupabaseClient<Database>;

export interface ServerCookieAdapter {
  getAll: () => Array<{ name: string; value: string }>;
  setAll?: (cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) => void;
}

export interface ServerSupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  cookies: ServerCookieAdapter;
  accessToken?: string;
}

export interface AdminSupabaseConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
}

export function assertServerRuntime(operation: string): void {
  if (typeof window !== 'undefined') {
    throw new Error(
      `Security violation: "${operation}" can only be executed in a server-side runtime.`,
    );
  }
}

export function createServerSupabaseClient(
  config: ServerSupabaseConfig | { cookies: ServerCookieAdapter; accessToken?: string },
): ServerSupabaseClient {
  assertServerRuntime('createServerSupabaseClient');

  let supabaseUrl: string;
  let supabaseAnonKey: string;

  if ('supabaseUrl' in config && 'supabaseAnonKey' in config) {
    supabaseUrl = config.supabaseUrl;
    supabaseAnonKey = config.supabaseAnonKey;
  } else {
    const env = requirePublicWebEnv({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    });
    supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
    supabaseAnonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  }

  return createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    ...(config.accessToken
      ? {
          global: {
            headers: {
              Authorization: `Bearer ${config.accessToken}`,
            },
          },
        }
      : {}),
    cookies: {
      getAll() {
        return config.cookies.getAll();
      },
      setAll(cookiesToSet) {
        config.cookies.setAll?.(cookiesToSet);
      },
    },
  });
}

/**
 * Creates a privileged Supabase client authenticated with SUPABASE_SERVICE_ROLE_KEY.
 * Bypasses Row Level Security. Must ONLY be used inside verified server-only handlers.
 */
export function createAdminSupabaseClient(config?: AdminSupabaseConfig): ServerSupabaseClient {
  assertServerRuntime('createAdminSupabaseClient');

  let supabaseUrl: string;
  let serviceRoleKey: string;

  if (config) {
    supabaseUrl = config.supabaseUrl;
    serviceRoleKey = config.serviceRoleKey;
  } else {
    const env = requireServerEnv({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      GEMINI_MODEL: process.env.GEMINI_MODEL,
      GEMINI_EMBEDDING_MODEL: process.env.GEMINI_EMBEDDING_MODEL,
    });
    supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
    serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  }

  return createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
