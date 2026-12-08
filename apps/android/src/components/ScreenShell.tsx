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

export function ScreenShell({
  title,
  subtitle,
  sectionCode = 'SYS // 01',
  children,
}: ScreenShellProps) {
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
            <View style={styles.headerMetaRow}>
              <View style={styles.sectionStamp}>
                <Text style={styles.sectionStampText}>{sectionCode}</Text>
              </View>
              <View style={styles.headerRule} />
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
      <View style={styles.alertStamp}>
        <Text style={styles.alertStampText}>ALERT</Text>
      </View>
      <Text style={styles.errorMessage}>{message}</Text>
    </View>
  );
}

export function SuccessBanner({ message }: { message: string }) {
  return (
    <View style={styles.successBanner} accessibilityRole="text">
      <Text style={styles.successTitle}>STATUS // CONFIRMED</Text>
      <Text style={styles.successMessage}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: swissPalette.white,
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
    gap: 6,
    paddingBottom: 14,
    borderBottomWidth: swissGeometry.borderHeavy,
    borderBottomColor: swissPalette.black,
  },
  headerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionStamp: {
    backgroundColor: swissPalette.red,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.black,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  sectionStampText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
    color: swissPalette.black,
    textTransform: 'uppercase',
  },
  headerRule: {
    flex: 1,
    height: 2,
    backgroundColor: swissPalette.black,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5,
    textTransform: 'uppercase',
    color: swissPalette.black,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: swissPalette.black,
    opacity: 0.75,
  },
  body: {
    gap: 14,
  },
  card: {
    backgroundColor: swissPalette.white,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.black,
    borderRadius: 0,
    padding: 16,
    gap: 10,
  },
  cardMuted: {
    backgroundColor: swissPalette.muted,
  },
  cardHeader: {
    gap: 6,
    borderBottomWidth: swissGeometry.borderStandard,
    borderBottomColor: swissPalette.black,
    paddingBottom: 8,
  },
  cardTag: {
    alignSelf: 'flex-start',
    backgroundColor: swissPalette.black,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  cardTagText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
    color: swissPalette.white,
    textTransform: 'uppercase',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: swissPalette.black,
  },
  cardDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: swissPalette.black,
    opacity: 0.85,
  },
  errorBanner: {
    backgroundColor: swissPalette.red,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.black,
    borderRadius: 0,
    padding: 12,
    gap: 6,
  },
  alertStamp: {
    alignSelf: 'flex-start',
    backgroundColor: swissPalette.black,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  alertStampText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
    color: swissPalette.white,
  },
  errorMessage: {
    fontSize: 13,
    fontWeight: '700',
    color: swissPalette.black,
  },
  successBanner: {
    backgroundColor: swissPalette.muted,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.black,
    borderLeftWidth: 8,
    borderLeftColor: swissPalette.black,
    borderRadius: 0,
    padding: 12,
    gap: 4,
  },
  successTitle: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
    color: swissPalette.black,
  },
  successMessage: {
    fontSize: 13,
    fontWeight: '600',
    color: swissPalette.black,
  },
});
