import { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { registerInputSchema } from '@civiclens/validation';
import {
  ErrorBanner,
  InfoCard,
  ScreenShell,
  SuccessBanner,
} from '../../src/components/ScreenShell';
import { useAuth } from '../../src/context/AuthContext';
import { getAndroidSupabaseClient } from '../../src/lib/supabase';

export default function RegisterScreen() {
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleRegister = async () => {
    setErrorMessage(null);
    setNotice(null);

    const parsed = registerInputSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      phone,
      acceptTerms,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getAndroidSupabaseClient();
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: 'civiclens://auth/callback',
          data: {
            full_name: parsed.data.fullName,
            ...(parsed.data.phone ? { phone: parsed.data.phone } : {}),
          },
        },
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrorMessage('An account with this email already exists. Please sign in.');
        return;
      }

      if (data.session) {
        await refreshProfile();
        router.replace('/(tabs)');
      } else {
        setPendingEmail(parsed.data.email);
        setNotice(
          `Verification link sent to ${parsed.data.email}. Verify your email before signing in.`,
        );
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!pendingEmail) return;
    try {
      const supabase = getAndroidSupabaseClient();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: pendingEmail,
        options: { emailRedirectTo: 'civiclens://auth/callback' },
      });
      if (error) {
        setErrorMessage(error.message);
      } else {
        setNotice(`A new verification email was sent to ${pendingEmail}.`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to resend email.');
    }
  };

  return (
    <ScreenShell
      title="Create Citizen Account"
      subtitle="All new accounts default to the citizen role server-side"
    >
      {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
      {notice ? <SuccessBanner message={notice} /> : null}
      {pendingEmail ? (
        <Pressable style={styles.outlineButton} onPress={() => void handleResend()}>
          <Text style={styles.outlineButtonText}>Resend Verification Email</Text>
        </Pressable>
      ) : null}

      <InfoCard title="Citizen Details">
        <View style={styles.field}>
          <Text style={styles.label}>Full Name</Text>
          <TextInput
            style={styles.input}
            placeholder="Aarav Sharma"
            value={fullName}
            onChangeText={setFullName}
          />
        </View>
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
          <Text style={styles.label}>Phone (optional)</Text>
          <TextInput
            style={styles.input}
            keyboardType="phone-pad"
            placeholder="+91 98765 43210"
            value={phone}
            onChangeText={setPhone}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            secureTextEntry={!showPassword}
            placeholder="8+ chars, upper/lower/number/symbol"
            value={password}
            onChangeText={setPassword}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Confirm Password</Text>
          <TextInput
            style={styles.input}
            secureTextEntry={!showPassword}
            placeholder="Re-enter password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />
          <Pressable onPress={() => setShowPassword((prev) => !prev)}>
            <Text style={styles.linkSmall}>
              {showPassword ? 'Hide passwords' : 'Show passwords'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.switchRow}>
          <Switch value={acceptTerms} onValueChange={setAcceptTerms} />
          <Text style={styles.termsText}>
            I accept the CivicLens Terms of Service and Privacy Policy.
          </Text>
        </View>

        <Pressable
          style={[styles.button, submitting && styles.buttonDisabled]}
          onPress={() => void handleRegister()}
          disabled={submitting}
        >
          <Text style={styles.buttonText}>{submitting ? 'Registering...' : 'Create Account'}</Text>
        </Pressable>
        <Link href="/(auth)/login" style={styles.link}>
          Already have an account? Sign In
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  termsText: {
    flex: 1,
    fontSize: 12,
    color: '#334155',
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
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  outlineButtonText: { color: '#0F172A', fontWeight: '600' },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  link: { marginTop: 8, color: '#1D4ED8', fontWeight: '600', textAlign: 'center' },
  linkSmall: { color: '#1D4ED8', fontWeight: '600', fontSize: 13 },
});
