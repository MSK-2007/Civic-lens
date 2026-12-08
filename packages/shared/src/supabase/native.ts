import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';
import { requireExpoEnv } from '@civiclens/validation';
import type { Database } from './database.types.js';

export type NativeSupabaseClient = SupabaseClient<Database>;

export interface NativeSupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  storage: SupportedStorage;
}

export function createNativeSupabaseClient(config: NativeSupabaseConfig): NativeSupabaseClient {
  const validated = requireExpoEnv({
    EXPO_PUBLIC_SUPABASE_URL: config.supabaseUrl,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: config.supabaseAnonKey,
    EXPO_PUBLIC_API_URL: 'http://localhost:3000',
  });

  return createClient<Database>(
    validated.EXPO_PUBLIC_SUPABASE_URL,
    validated.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    {
      auth: {
        storage: config.storage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    },
  );
}
