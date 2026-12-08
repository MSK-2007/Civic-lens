import {
  createNativeSupabaseClient,
  type NativeSupabaseClient,
} from '@civiclens/shared/supabase-native';
import { getAndroidEnv } from '../config/env';
import { expoSecureStoreAdapter } from './secure-storage';

let cachedClient: NativeSupabaseClient | null = null;

export function getAndroidSupabaseClient(): NativeSupabaseClient {
  if (cachedClient) {
    return cachedClient;
  }

  const envResult = getAndroidEnv();
  if (!envResult.configured) {
    const details = envResult.issues.map((i) => `${i.key}: ${i.message}`).join('; ');
    throw new Error(`Android Supabase client is not configured (${details}).`);
  }

  cachedClient = createNativeSupabaseClient({
    supabaseUrl: envResult.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: envResult.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    storage: expoSecureStoreAdapter,
  });

  return cachedClient;
}
