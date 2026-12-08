import { useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { forgotPasswordInputSchema } from '@civiclens/validation';
import {
  ErrorBanner,
  InfoCard,
  ScreenShell,
  SuccessBanner,
} from '../../src/components/ScreenShell';
import { getAndroidSupabaseClient } from '../../src/lib/supabase';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleRequestRecovery = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = forgotPasswordInputSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getAndroidSupabaseClient();
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
        redirectTo: 'civiclens://auth/callback?next=reset-password',
      });
      if (error) {
        setErrorMessage(error.message);
      } else {
        setSuccessMessage('If an account exists for that email, a recovery link has been sent.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to send recovery email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenShell title="Recover Password" subtitle="Send a Supabase password reset link">
      {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
      {successMessage ? <SuccessBanner message={successMessage} /> : null}
      <InfoCard title="Registered Email">
        <View style={styles.field}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="citizen@example.org"
            value={email}
            onChangeText={setEmail}
          />
        </View>
        <Pressable
          style={[styles.button, submitting && styles.buttonDisabled]}
          onPress={() => void handleRequestRecovery()}
          disabled={submitting}
        >
          <Text style={styles.buttonText}>{submitting ? 'Sending...' : 'Send Recovery Link'}</Text>
        </Pressable>
        <Link href="/(auth)/login" style={styles.link}>
          Back to Sign In
        </Link>
      </InfoCard>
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
