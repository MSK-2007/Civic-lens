import { useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, Text, TextInput, View } from 'react-native';
import { forgotPasswordInputSchema } from '@civiclens/validation';
import {
  ErrorBanner,
  InfoCard,
  ScreenShell,
  SuccessBanner,
} from '../../src/components/ScreenShell';
import { getAndroidSupabaseClient } from '../../src/lib/supabase';
import { swissStyles } from '../../src/theme/swiss';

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
    <ScreenShell
      sectionCode="AUTH // 03"
      title="Recover Password"
      subtitle="Send a Supabase password reset link"
    >
      {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
      {successMessage ? <SuccessBanner message={successMessage} /> : null}
      <InfoCard numberTag="01 // DISPATCH" title="Registered Email">
        <View style={swissStyles.field}>
          <Text style={swissStyles.label}>Email</Text>
          <TextInput
            style={swissStyles.input}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="citizen@example.org"
            value={email}
            onChangeText={setEmail}
          />
        </View>
        <Pressable
          style={[swissStyles.primaryButton, submitting && swissStyles.buttonDisabled]}
          onPress={() => void handleRequestRecovery()}
          disabled={submitting}
        >
          <Text style={swissStyles.primaryButtonText}>
            {submitting ? 'Sending...' : 'Send Recovery Link →'}
          </Text>
        </Pressable>
        <Link href="/(auth)/login" style={swissStyles.link}>
          ← Back to Sign In
        </Link>
      </InfoCard>
    </ScreenShell>
  );
}
