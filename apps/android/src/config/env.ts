import { validateExpoEnv, type EnvValidationIssue, type ExpoEnv } from '@civiclens/validation';

export type AndroidEnvResult =
  { configured: true; env: ExpoEnv } | { configured: false; issues: EnvValidationIssue[] };

export function getAndroidEnv(): AndroidEnvResult {
  const result = validateExpoEnv({
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  });

  if (result.success) {
    return { configured: true, env: result.data };
  }
  return { configured: false, issues: result.issues };
}
