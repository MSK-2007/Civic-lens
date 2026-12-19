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
import { swissPalette, swissStyles } from '../../src/theme/swiss';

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
      sectionCode="AUTH // 02"
      title="Create Citizen Account"
      subtitle="All new accounts default to the citizen role server-side"
    >
      {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
      {notice ? <SuccessBanner message={notice} /> : null}
      {pendingEmail ? (
        <Pressable style={swissStyles.secondaryButton} onPress={() => void handleResend()}>
          <Text style={swissStyles.secondaryButtonText}>Resend Verification Email</Text>
        </Pressable>
      ) : null}

      <InfoCard title="Citizen Details">
        <View style={swissStyles.field}>
          <Text style={swissStyles.label}>Full Name</Text>
          <TextInput
            style={swissStyles.input}
            placeholder="Aarav Sharma"
            value={fullName}
            onChangeText={setFullName}
          />
        </View>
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
        <View style={swissStyles.field}>
          <Text style={swissStyles.label}>Phone (optional)</Text>
          <TextInput
            style={swissStyles.input}
            keyboardType="phone-pad"
            placeholder="+91 98765 43210"
            value={phone}
            onChangeText={setPhone}
          />
        </View>
        <View style={swissStyles.field}>
          <Text style={swissStyles.label}>Password</Text>
          <TextInput
            style={swissStyles.input}
            secureTextEntry={!showPassword}
            placeholder="8+ chars, upper/lower/number/symbol"
            value={password}
            onChangeText={setPassword}
          />
        </View>
        <View style={swissStyles.field}>
          <Text style={swissStyles.label}>Confirm Password</Text>
          <TextInput
            style={swissStyles.input}
            secureTextEntry={!showPassword}
            placeholder="Re-enter password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />
          <Pressable onPress={() => setShowPassword((prev) => !prev)} hitSlop={8}>
            <Text style={swissStyles.linkSmall}>
              {showPassword ? 'Hide passwords' : 'Show passwords'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.switchRow}>
          <Switch
            value={acceptTerms}
            onValueChange={setAcceptTerms}
            trackColor={{ false: swissPalette.border, true: swissPalette.primary }}
            thumbColor={swissPalette.white}
          />
          <Text style={styles.termsText}>
            I accept the CivicLens Terms of Service and Privacy Policy.
          </Text>
        </View>

        <Pressable
          style={[swissStyles.primaryButton, submitting && swissStyles.buttonDisabled]}
          onPress={() => void handleRegister()}
          disabled={submitting}
        >
          <Text style={swissStyles.primaryButtonText}>
            {submitting ? 'Registering...' : 'Create Account →'}
          </Text>
        </Pressable>
        <Link href="/(auth)/login" style={swissStyles.link}>
          Already registered? Sign In
        </Link>
      </InfoCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
    borderWidth: 1,
    borderColor: swissPalette.border,
    borderRadius: 12,
    backgroundColor: swissPalette.background,
    padding: 12,
  },
  termsText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: swissPalette.textSecondary,
  },
});
