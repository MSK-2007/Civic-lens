import { Link } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ErrorBanner, InfoCard, ScreenShell } from '../src/components/ScreenShell';
import { getAndroidEnv } from '../src/config/env';
import { useAuth } from '../src/context/AuthContext';
import { swissGeometry, swissPalette, swissStyles } from '../src/theme/swiss';

export default function WelcomeScreen() {
  const envStatus = getAndroidEnv();
  const { initializing, user, role, authNotice } = useAuth();

  return (
    <ScreenShell title="CivicLens" subtitle="Report civic issues and track their resolution">
      {authNotice ? <ErrorBanner message={authNotice} /> : null}

      <InfoCard
        numberTag="Welcome"
        title="Citizen Portal"
        description="Sign in to report issues with GPS coordinates, attach photos or documents, and track updates."
      >
        {initializing ? (
          <ActivityIndicator size="small" color={swissPalette.primary} />
        ) : user ? (
          <View style={styles.actions}>
            <View style={styles.signedInBanner}>
              <Text style={styles.signedInText}>
                Signed in as {user.fullName} ({role})
              </Text>
            </View>
            <Link href="/(tabs)" asChild>
              <Pressable style={swissStyles.primaryButton}>
                <Text style={swissStyles.primaryButtonText}>Open Citizen Workspace →</Text>
              </Pressable>
            </Link>
          </View>
        ) : (
          <View style={styles.actions}>
            <Link href="/(auth)/login" asChild>
              <Pressable style={swissStyles.primaryButton}>
                <Text style={swissStyles.primaryButtonText}>Sign In →</Text>
              </Pressable>
            </Link>
            <Link href="/(auth)/register" asChild>
              <Pressable style={swissStyles.secondaryButton}>
                <Text style={swissStyles.secondaryButtonText}>Create Citizen Account</Text>
              </Pressable>
            </Link>
          </View>
        )}
      </InfoCard>

      <InfoCard
        numberTag="Connection"
        muted
        title="Environment Status"
        description={
          envStatus.configured
            ? `TARGET API: ${envStatus.env.EXPO_PUBLIC_API_URL}`
            : `PENDING EXPO ENV VARS: ${envStatus.issues.map((i) => i.key).join(', ')}`
        }
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  actions: {
    gap: 10,
    marginTop: 6,
  },
  signedInBanner: {
    borderWidth: swissGeometry.borderStandard,
    borderColor: '#D9CFFC',
    borderRadius: 12,
    backgroundColor: swissPalette.softPurple,
    padding: 12,
  },
  signedInText: {
    fontSize: 13,
    fontWeight: '600',
    color: swissPalette.primary,
  },
});
