import { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { loginInputSchema } from '@civiclens/validation';
import {
  ErrorBanner,
  InfoCard,
  ScreenShell,
  SuccessBanner,
} from '../../src/components/ScreenShell';
import { useAuth } from '../../src/context/AuthContext';
import { getAndroidApiClient } from '../../src/lib/api';
import { performAndroidGoogleOAuth } from '../../src/lib/oauth';
import { getAndroidSupabaseClient } from '../../src/lib/supabase';
import { swissPalette, swissStyles } from '../../src/theme/swiss';

export default function LoginScreen() {
  const router = useRouter();
  const { authNotice, clearAuthNotice, refreshProfile } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleSignIn = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setUnverifiedEmail(null);
    clearAuthNotice();

    const parsed = loginInputSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getAndroidSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        if (error.message.toLowerCase().includes('email not confirmed')) {
          setUnverifiedEmail(parsed.data.email);
          setErrorMessage('Verify your email address before signing in.');
        } else {
          setErrorMessage(error.message);
        }
        return;
      }

      const apiClient = getAndroidApiClient();
      const me = await apiClient.getAuthMe();
      await apiClient.recordSecurityEvent('auth.login', 'android').catch(() => undefined);
      await refreshProfile();

      if (!me.user.isActive) {
        await supabase.auth.signOut();
        setErrorMessage('Your account is suspended. Contact an administrator.');
        return;
      }

      router.replace('/(tabs)');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    clearAuthNotice();
    setGoogleSubmitting(true);

    try {
      const supabase = getAndroidSupabaseClient();
      const outcome = await performAndroidGoogleOAuth(supabase);
      if (outcome.status === 'cancelled') {
        setErrorMessage('Google sign-in was cancelled.');
        return;
      }
      if (outcome.status === 'error') {
        setErrorMessage(outcome.message);
        return;
      }

      const apiClient = getAndroidApiClient();
      await apiClient.recordSecurityEvent('auth.oauth_login', 'google').catch(() => undefined);
      await refreshProfile();
      router.replace('/(tabs)');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedEmail) return;
    try {
      const supabase = getAndroidSupabaseClient();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: unverifiedEmail,
        options: { emailRedirectTo: 'civiclens://auth/callback' },
      });
      if (error) {
        setErrorMessage(error.message);
      } else {
        setStatusMessage(`Verification email resent to ${unverifiedEmail}.`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to resend verification email.');
    }
  };

  return (
    <ScreenShell
      sectionCode="AUTH // 01"
      title="Sign In"
      subtitle="Supabase Auth backed by SecureStore encrypted storage"
    >
      {authNotice ? <ErrorBanner message={authNotice} /> : null}
      {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
      {statusMessage ? <SuccessBanner message={statusMessage} /> : null}

      {unverifiedEmail ? (
        <Pressable
          style={swissStyles.secondaryButton}
          onPress={() => void handleResendVerification()}
        >
          <Text style={swissStyles.secondaryButtonText}>Resend Verification Email</Text>
        </Pressable>
      ) : null}

      <InfoCard numberTag="01 // CREDENTIALS" title="Account Credentials">
        <View style={swissStyles.field}>
          <Text style={swissStyles.label}>Email</Text>
          <TextInput
            style={swissStyles.input}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="citizen@example.org"
            placeholderTextColor={swissPalette.black}
            value={email}
            onChangeText={setEmail}
          />
        </View>
        <View style={swissStyles.field}>
          <Text style={swissStyles.label}>Password</Text>
          <TextInput
            style={swissStyles.input}
            secureTextEntry={!showPassword}
            placeholder="Enter your password"
            placeholderTextColor={swissPalette.black}
            value={password}
            onChangeText={setPassword}
          />
          <View style={styles.rowBetween}>
            <Pressable onPress={() => setShowPassword((prev) => !prev)} hitSlop={8}>
              <Text style={swissStyles.linkSmall}>
                {showPassword ? 'Hide password' : 'Show password'}
              </Text>
            </Pressable>
            <Link href="/(auth)/forgot-password" style={swissStyles.linkSmall}>
              Forgot password?
            </Link>
          </View>
        </View>
        <Pressable
          style={[swissStyles.primaryButton, submitting && swissStyles.buttonDisabled]}
          onPress={() => void handleSignIn()}
          disabled={submitting || googleSubmitting}
        >
          <Text style={swissStyles.primaryButtonText}>
            {submitting ? 'Signing In...' : 'Sign In →'}
          </Text>
        </Pressable>
        <Pressable
          style={[swissStyles.secondaryButton, googleSubmitting && swissStyles.buttonDisabled]}
          onPress={() => void handleGoogleSignIn()}
          disabled={submitting || googleSubmitting}
        >
          <Text style={swissStyles.secondaryButtonText}>
            {googleSubmitting ? 'Connecting Google...' : 'Continue with Google'}
          </Text>
        </Pressable>
        <Link href="/(auth)/register" style={swissStyles.link}>
          Create citizen account →
        </Link>
      </InfoCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
});
