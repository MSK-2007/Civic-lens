import { Link } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ErrorBanner, InfoCard, ScreenShell } from '../src/components/ScreenShell';
import { getAndroidEnv } from '../src/config/env';
import { useAuth } from '../src/context/AuthContext';

export default function WelcomeScreen() {
  const envStatus = getAndroidEnv();
  const { initializing, user, role, authNotice } = useAuth();

  return (
    <ScreenShell
      title="CivicLens"
      subtitle="Smart Public Issue Prioritization & Management — Android"
    >
      {authNotice ? <ErrorBanner message={authNotice} /> : null}

      <InfoCard
        title="Welcome to CivicLens Mobile"
        description="Authenticate with the shared Supabase Auth backend, manage your civic profile, and prepare for real-time civic reporting."
      >
        {initializing ? (
          <ActivityIndicator size="small" color="#1D4ED8" />
        ) : user ? (
          <View style={styles.actions}>
            <Text style={styles.signedInText}>
              Signed in as {user.fullName} ({role})
            </Text>
            <Link href="/(tabs)" asChild>
              <Pressable style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>Open Citizen Workspace</Text>
              </Pressable>
            </Link>
          </View>
        ) : (
          <View style={styles.actions}>
            <Link href="/(auth)/login" asChild>
              <Pressable style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>Sign In</Text>
              </Pressable>
            </Link>
            <Link href="/(auth)/register" asChild>
              <Pressable style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Create Citizen Account</Text>
              </Pressable>
            </Link>
          </View>
        )}
      </InfoCard>

      <InfoCard
        title="Environment Readiness"
        description={
          envStatus.configured
            ? `Target API: ${envStatus.env.EXPO_PUBLIC_API_URL}`
            : `Public Expo environment variables pending configuration (${envStatus.issues.map((i) => i.key).join(', ')}).`
        }
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  actions: {
    gap: 10,
    marginTop: 8,
  },
  signedInText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#166534',
  },
  primaryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryButton: {
    backgroundColor: '#0F172A',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
