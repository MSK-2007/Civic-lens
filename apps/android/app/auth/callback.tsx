import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { ActivityIndicator } from 'react-native';
import { ErrorBanner, InfoCard, ScreenShell } from '../../src/components/ScreenShell';
import { parseAuthCallbackUrl } from '../../src/lib/oauth-parser';
import { getAndroidSupabaseClient } from '../../src/lib/supabase';
import { useAuth } from '../../src/context/AuthContext';
import { swissPalette } from '../../src/theme/swiss';

export default function AndroidAuthCallbackScreen() {
  const router = useRouter();
  const url = Linking.useURL();
  const { refreshProfile } = useAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;
    let active = true;

    async function completeCallback(incomingUrl: string) {
      const parsed = parseAuthCallbackUrl(incomingUrl);
      if (parsed.cancelled) {
        router.replace('/(auth)/login');
        return;
      }
      if (parsed.error) {
        if (active) setError(parsed.errorDescription ?? parsed.error);
        return;
      }

      try {
        const supabase = getAndroidSupabaseClient();
        if (parsed.code) {
          const { error: exErr } = await supabase.auth.exchangeCodeForSession(parsed.code);
          if (exErr) {
            if (active) setError(exErr.message);
            return;
          }
        } else if (parsed.accessToken && parsed.refreshToken) {
          const { error: setErr } = await supabase.auth.setSession({
            access_token: parsed.accessToken,
            refresh_token: parsed.refreshToken,
          });
          if (setErr) {
            if (active) setError(setErr.message);
            return;
          }
        }

        await refreshProfile();
        if (parsed.type === 'recovery' || incomingUrl.includes('reset-password')) {
          router.replace('/(auth)/reset-password');
        } else {
          router.replace('/(tabs)');
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to complete authentication.');
        }
      }
    }

    void completeCallback(url);
    return () => {
      active = false;
    };
  }, [refreshProfile, router, url]);

  return (
    <ScreenShell
      sectionCode="AUTH // CB"
      title="Completing Sign-In"
      subtitle="Verifying Supabase deep-link callback"
    >
      {error ? (
        <ErrorBanner message={error} />
      ) : (
        <InfoCard
          numberTag="SESSION EXCHANGE"
          title="Authenticating"
          description="Exchanging session credentials securely."
        >
          <ActivityIndicator size="small" color={swissPalette.red} />
        </InfoCard>
      )}
    </ScreenShell>
  );
}
