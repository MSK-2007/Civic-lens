import { useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { resetPasswordInputSchema } from '@civiclens/validation';
import {
  ErrorBanner,
  InfoCard,
  ScreenShell,
  SuccessBanner,
} from '../../src/components/ScreenShell';
import { getAndroidApiClient } from '../../src/lib/api';
import { getAndroidSupabaseClient } from '../../src/lib/supabase';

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
    <ScreenShell title="Set New Password" subtitle="Complete password recovery">
      {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
      {successMessage ? <SuccessBanner message={successMessage} /> : null}
      {checking ? (
        <InfoCard title="Checking Session" description="Validating recovery token..." />
      ) : !hasSession ? (
        <InfoCard
          title="Recovery Token Missing or Expired"
          description="Request a new password recovery email to obtain a valid recovery session."
        >
          <Link href="/(auth)/forgot-password" style={styles.link}>
            Request New Recovery Email
          </Link>
        </InfoCard>
      ) : (
        <InfoCard title="Choose New Password">
          <View style={styles.field}>
            <Text style={styles.label}>New Password</Text>
            <TextInput
              style={styles.input}
              secureTextEntry
              placeholder="8+ chars, upper/lower/number/symbol"
              value={password}
              onChangeText={setPassword}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Confirm New Password</Text>
            <TextInput
              style={styles.input}
              secureTextEntry
              placeholder="Re-enter password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
            />
          </View>
          <Pressable
            style={[styles.button, submitting && styles.buttonDisabled]}
            onPress={() => void handleReset()}
            disabled={submitting}
          >
            <Text style={styles.buttonText}>{submitting ? 'Updating...' : 'Update Password'}</Text>
          </Pressable>
        </InfoCard>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: '#FFFFFF',
  },
  button: {
    marginTop: 8,
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  link: { marginTop: 8, color: '#1D4ED8', fontWeight: '600', textAlign: 'center' },
});
