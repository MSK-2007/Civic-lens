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
        <Text style={styles.errorStamp}>CRITICAL // EXCEPTION</Text>
        <Text style={styles.errorHeading}>CivicLens Mobile Error</Text>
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
    backgroundColor: swissPalette.white,
  },
  errorBox: {
    width: '100%',
    borderWidth: swissGeometry.borderHeavy,
    borderColor: swissPalette.black,
    backgroundColor: swissPalette.muted,
    padding: 20,
    gap: 12,
  },
  errorStamp: {
    alignSelf: 'flex-start',
    backgroundColor: swissPalette.red,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.black,
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
    color: swissPalette.black,
  },
  errorHeading: {
    fontSize: 20,
    fontWeight: '900',
    textTransform: 'uppercase',
    color: swissPalette.black,
  },
  errorMessage: {
    fontSize: 13,
    lineHeight: 19,
    color: swissPalette.black,
  },
});
