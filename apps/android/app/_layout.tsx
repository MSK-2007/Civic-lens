import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/context/AuthContext';
import { swissGeometry, swissPalette, swissStyles } from '../src/theme/swiss';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={styles.errorContainer}>
      <View style={styles.errorBox}>
        <Text style={styles.errorStamp}>Notice</Text>
        <Text style={styles.errorHeading}>Something went wrong</Text>
        <Text style={styles.errorMessage}>{error.message}</Text>
        <Pressable onPress={retry} style={swissStyles.primaryButton}>
          <Text style={swissStyles.primaryButtonText}>Reload Screen</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="complaints/[id]" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="auth/callback" />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: swissPalette.background,
  },
  errorBox: {
    width: '100%',
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.border,
    borderRadius: swissGeometry.radiusCard,
    backgroundColor: swissPalette.surface,
    padding: 20,
    gap: 12,
  },
  errorStamp: {
    alignSelf: 'flex-start',
    backgroundColor: swissPalette.softRed,
    borderRadius: swissGeometry.radiusPill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 11,
    fontWeight: '700',
    color: '#B4232A',
  },
  errorHeading: {
    fontSize: 20,
    fontWeight: '800',
    color: swissPalette.textPrimary,
  },
  errorMessage: {
    fontSize: 13,
    lineHeight: 19,
    color: swissPalette.textSecondary,
  },
});
