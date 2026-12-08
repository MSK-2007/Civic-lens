import { useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Pressable, Text, TextInput, View } from 'react-native';
import { resetPasswordInputSchema } from '@civiclens/validation';
import {
  ErrorBanner,
  InfoCard,
  ScreenShell,
  SuccessBanner,
} from '../../src/components/ScreenShell';
import { getAndroidApiClient } from '../../src/lib/api';
import { getAndroidSupabaseClient } from '../../src/lib/supabase';
import { swissStyles } from '../../src/theme/swiss';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function checkRecovery() {
      try {
        const supabase = getAndroidSupabaseClient();
        const { data } = await supabase.auth.getSession();
        if (active) setHasSession(Boolean(data.session));
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to verify recovery session.',
          );
        }
      } finally {
        if (active) setChecking(false);
      }
    }
    void checkRecovery();
    return () => {
      active = false;
    };
  }, []);

  const handleReset = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = resetPasswordInputSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getAndroidSupabaseClient();
      const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
      if (error) {
        setErrorMessage(error.message);
        return;
      }

      const apiClient = getAndroidApiClient();
      await apiClient.recordSecurityEvent('auth.password_reset', 'android').catch(() => undefined);
      await supabase.auth.signOut();
      setSuccessMessage('Password updated. Sign in with your new password.');
      router.replace('/(auth)/login');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Password update failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenShell
      sectionCode="AUTH // 04"
      title="Set New Password"
      subtitle="Complete password recovery"
    >
      {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
      {successMessage ? <SuccessBanner message={successMessage} /> : null}
      {checking ? (
        <InfoCard title="Checking Session" description="Validating recovery token..." />
      ) : !hasSession ? (
        <InfoCard
          numberTag="EXPIRED TOKEN"
          muted
          title="Recovery Token Missing or Expired"
          description="Request a new password recovery email to obtain a valid recovery session."
        >
          <Link href="/(auth)/forgot-password" style={swissStyles.link}>
            Request New Recovery Email →
          </Link>
        </InfoCard>
      ) : (
        <InfoCard numberTag="01 // PASSWORD RESET" title="Choose New Password">
          <View style={swissStyles.field}>
            <Text style={swissStyles.label}>New Password</Text>
            <TextInput
              style={swissStyles.input}
              secureTextEntry
              placeholder="8+ chars, upper/lower/number/symbol"
              value={password}
              onChangeText={setPassword}
            />
          </View>
          <View style={swissStyles.field}>
            <Text style={swissStyles.label}>Confirm New Password</Text>
            <TextInput
              style={swissStyles.input}
              secureTextEntry
              placeholder="Re-enter password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
            />
          </View>
          <Pressable
            style={[swissStyles.primaryButton, submitting && swissStyles.buttonDisabled]}
            onPress={() => void handleReset()}
            disabled={submitting}
          >
            <Text style={swissStyles.primaryButtonText}>
              {submitting ? 'Updating...' : 'Update Password →'}
            </Text>
          </Pressable>
        </InfoCard>
      )}
    </ScreenShell>
  );
}
