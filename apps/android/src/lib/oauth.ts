import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import type { NativeSupabaseClient } from '@civiclens/shared/supabase-native';
import { parseAuthCallbackUrl } from './oauth-parser';

WebBrowser.maybeCompleteAuthSession();

export function buildAndroidAuthRedirectUri(): string {
  return AuthSession.makeRedirectUri({
    scheme: 'civiclens',
    path: 'auth/callback',
  });
}

export type AndroidOAuthOutcome =
  { status: 'success' } | { status: 'cancelled' } | { status: 'error'; message: string };

export async function performAndroidGoogleOAuth(
  supabase: NativeSupabaseClient,
): Promise<AndroidOAuthOutcome> {
  const redirectTo = buildAndroidAuthRedirectUri();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });

  if (error || !data?.url) {
    return {
      status: 'error',
      message: error?.message ?? 'Unable to initialize Google OAuth session.',
    };
  }

  const browserResult = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

  if (browserResult.type === 'cancel' || browserResult.type === 'dismiss') {
    return { status: 'cancelled' };
  }

  if (browserResult.type !== 'success' || !browserResult.url) {
    return {
      status: 'error',
      message: 'Google authentication did not return a callback URL.',
    };
  }

  const parsed = parseAuthCallbackUrl(browserResult.url);

  if (parsed.cancelled) {
    return { status: 'cancelled' };
  }

  if (parsed.error) {
    return {
      status: 'error',
      message: parsed.errorDescription ?? parsed.error,
    };
  }

  if (parsed.code) {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(parsed.code);
    if (exchangeError) {
      return { status: 'error', message: exchangeError.message };
    }
    return { status: 'success' };
  }

  if (parsed.accessToken && parsed.refreshToken) {
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: parsed.accessToken,
      refresh_token: parsed.refreshToken,
    });
    if (sessionError) {
      return { status: 'error', message: sessionError.message };
    }
    return { status: 'success' };
  }

  return {
    status: 'error',
    message: 'OAuth callback did not contain a valid authorization code or session tokens.',
  };
}
