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
    <ScreenShell title="Sign In" subtitle="Supabase Auth backed by SecureStore encrypted storage">
      {authNotice ? <ErrorBanner message={authNotice} /> : null}
      {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
      {statusMessage ? <SuccessBanner message={statusMessage} /> : null}

      {unverifiedEmail ? (
        <Pressable style={styles.outlineButton} onPress={() => void handleResendVerification()}>
          <Text style={styles.outlineButtonText}>Resend Verification Email</Text>
        </Pressable>
      ) : null}

      <InfoCard title="Account Credentials">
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
        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            secureTextEntry={!showPassword}
            placeholder="Enter your password"
            value={password}
            onChangeText={setPassword}
          />
          <View style={styles.rowBetween}>
            <Pressable onPress={() => setShowPassword((prev) => !prev)}>
              <Text style={styles.linkSmall}>
                {showPassword ? 'Hide password' : 'Show password'}
              </Text>
            </Pressable>
            <Link href="/(auth)/forgot-password" style={styles.linkSmall}>
              Forgot password?
            </Link>
          </View>
        </View>
        <Pressable
          style={[styles.button, submitting && styles.buttonDisabled]}
          onPress={() => void handleSignIn()}
          disabled={submitting || googleSubmitting}
        >
          <Text style={styles.buttonText}>{submitting ? 'Signing In...' : 'Sign In'}</Text>
        </Pressable>
        <Pressable
          style={[styles.outlineButton, googleSubmitting && styles.buttonDisabled]}
          onPress={() => void handleGoogleSignIn()}
          disabled={submitting || googleSubmitting}
        >
          <Text style={styles.outlineButtonText}>
            {googleSubmitting ? 'Connecting Google...' : 'Continue with Google'}
          </Text>
        </Pressable>
        <Link href="/(auth)/register" style={styles.link}>
          Need an account? Create citizen account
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
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  button: {
    marginTop: 8,
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  outlineButtonText: { color: '#0F172A', fontWeight: '600', fontSize: 15 },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  link: { marginTop: 8, color: '#1D4ED8', fontWeight: '600', textAlign: 'center' },
  linkSmall: { color: '#1D4ED8', fontWeight: '600', fontSize: 13 },
});
