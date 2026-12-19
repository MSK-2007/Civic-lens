import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { swissGeometry, swissPalette } from '../theme/swiss';

export interface ScreenShellProps {
  title: string;
  subtitle?: string;
  sectionCode?: string;
  children: ReactNode;
}

export function ScreenShell({ title, subtitle, children }: ScreenShellProps) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <View style={styles.brandDot} />
              <Text style={styles.brandName}>CivicLens</Text>
            </View>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          <View style={styles.body}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function InfoCard({
  title,
  description,
  numberTag,
  muted = false,
  children,
}: {
  title: string;
  description?: string;
  numberTag?: string;
  muted?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.card, muted && styles.cardMuted]}>
      <View style={styles.cardHeader}>
        {numberTag ? (
          <View style={styles.cardTag}>
            <Text style={styles.cardTagText}>{numberTag}</Text>
          </View>
        ) : null}
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      {description ? <Text style={styles.cardDescription}>{description}</Text> : null}
      {children}
    </View>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Text style={styles.errorTitle}>Attention</Text>
      <Text style={styles.errorMessage}>{message}</Text>
    </View>
  );
}

export function SuccessBanner({ message }: { message: string }) {
  return (
    <View style={styles.successBanner} accessibilityRole="text">
      <Text style={styles.successTitle}>Confirmed</Text>
      <Text style={styles.successMessage}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: swissPalette.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  header: {
    gap: 4,
    paddingBottom: 14,
    borderBottomWidth: swissGeometry.borderStandard,
    borderBottomColor: swissPalette.border,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: swissPalette.primary,
  },
  brandName: {
    fontSize: 12,
    fontWeight: '700',
    color: swissPalette.primary,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: swissPalette.textPrimary,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: swissPalette.textSecondary,
  },
  body: {
    gap: 14,
  },
  card: {
    backgroundColor: swissPalette.surface,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.border,
    borderRadius: swissGeometry.radiusCard,
    padding: 16,
    gap: 10,
  },
  cardMuted: {
    backgroundColor: '#F2F4FA',
  },
  cardHeader: {
    gap: 6,
    borderBottomWidth: swissGeometry.borderStandard,
    borderBottomColor: swissPalette.border,
    paddingBottom: 10,
  },
  cardTag: {
    alignSelf: 'flex-start',
    backgroundColor: swissPalette.softPurple,
    borderRadius: swissGeometry.radiusPill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  cardTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: swissPalette.primary,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: swissPalette.textPrimary,
  },
  cardDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: swissPalette.textSecondary,
  },
  errorBanner: {
    backgroundColor: swissPalette.softRed,
    borderWidth: swissGeometry.borderStandard,
    borderColor: '#F5C2C4',
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  errorTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B4232A',
  },
  errorMessage: {
    fontSize: 13,
    fontWeight: '500',
    color: '#7A272B',
  },
  successBanner: {
    backgroundColor: swissPalette.softGreen,
    borderWidth: swissGeometry.borderStandard,
    borderColor: '#BFEBD9',
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  successTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#147A59',
  },
  successMessage: {
    fontSize: 13,
    fontWeight: '500',
    color: '#147A59',
  },
});
