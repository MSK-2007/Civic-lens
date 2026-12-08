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
    <ScreenShell
      sectionCode="MOBILE // 00"
      title="CivicLens"
      subtitle="Public Issue Prioritization & Municipal SLA Operations"
    >
      {authNotice ? <ErrorBanner message={authNotice} /> : null}

      <InfoCard
        numberTag="01 // ENTRY"
        title="Citizen & Operations Portal"
        description="Authenticate with Supabase Auth, capture GPS coordinates, attach photo/PDF evidence, and track departmental SLAs."
      >
        {initializing ? (
          <ActivityIndicator size="small" color={swissPalette.red} />
        ) : user ? (
          <View style={styles.actions}>
            <View style={styles.signedInBanner}>
              <Text style={styles.signedInText}>
                AUTHENTICATED: {user.fullName} ({role})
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
        numberTag="02 // TELEMETRY"
        muted
        title="Environment Readiness"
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
    borderColor: swissPalette.black,
    backgroundColor: swissPalette.muted,
    padding: 10,
  },
  signedInText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: swissPalette.black,
  },
});
