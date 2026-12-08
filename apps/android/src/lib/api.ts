import { createApiClient, type CivicLensApiClient } from '@civiclens/api-client';
import { getAndroidEnv } from '../config/env';
import { getAndroidSupabaseClient } from './supabase';

export function getAndroidApiClient(): CivicLensApiClient {
  const envResult = getAndroidEnv();
  const baseUrl = envResult.configured
    ? envResult.env.EXPO_PUBLIC_API_URL
    : process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';

  return createApiClient({
    baseUrl,
    async getAccessToken() {
      const envStatus = getAndroidEnv();
      if (!envStatus.configured) {
        return null;
      }
      const supabase = getAndroidSupabaseClient();
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    },
  });
}
