import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { CommandOperationalMetrics } from '@civiclens/types';
import { DEPARTMENT_SEED_DATA } from '@civiclens/business-logic';
import { ErrorBanner, InfoCard, ScreenShell } from '../../src/components/ScreenShell';
import { useAuth } from '../../src/context/AuthContext';
import { getAndroidApiClient } from '../../src/lib/api';
import { swissGeometry, swissPalette, swissStyles } from '../../src/theme/swiss';

export default function AndroidHomeScreen() {
  const router = useRouter();
  const { user, role, departmentMemberships } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [totalComplaints, setTotalComplaints] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [opsMetrics, setOpsMetrics] = useState<CommandOperationalMetrics | null>(null);

  const isCommandRole = role === 'department_officer' || role === 'administrator';

  const loadSummary = useCallback(async () => {
    try {
      const api = getAndroidApiClient();
      const [complaintsRes, notificationsRes, metricsRes] = await Promise.all([
        api.listComplaints({ page: 1, pageSize: 1 }),
        api.listNotifications({ unreadOnly: true, page: 1, pageSize: 1 }),
        isCommandRole ? api.getOperationalMetrics().catch(() => null) : Promise.resolve(null),
      ]);
      setTotalComplaints(complaintsRes.total);
      setUnreadNotifications(notificationsRes.unreadCount);
      setOpsMetrics(metricsRes);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch live dashboard summary.');
    } finally {
      setLoading(false);
    }
  }, [isCommandRole]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  return (
    <ScreenShell
      sectionCode="PORTAL // HOME"
      title="CivicLens Mobile"
      subtitle={`${user?.fullName ?? 'User'} • ${(role ?? 'citizen').toUpperCase()}`}
    >
      {error ? <ErrorBanner message={error} /> : null}

      <InfoCard
        numberTag="01 // TELEMETRY"
        title="Live Operations Overview"
        description={
          role === 'department_officer'
            ? `Assigned to ${departmentMemberships.length} department(s)`
            : 'Real-time CivicLens backend connected via SecureStore authentication'
        }
      >
        {loading ? (
          <ActivityIndicator size="small" color={swissPalette.primary} />
        ) : (
          <View style={styles.metricsWrap}>
            <View style={styles.metricsRow}>
              <View style={styles.metricBox}>
                <Text style={styles.metricValue}>
                  {isCommandRole && opsMetrics ? opsMetrics.open : totalComplaints}
                </Text>
                <Text style={styles.metricLabel}>
                  {role === 'citizen' ? 'My Complaints' : 'Open Queue'}
                </Text>
              </View>
              <View style={[styles.metricBox, unreadNotifications > 0 && styles.metricBoxAccent]}>
                <Text style={styles.metricValue}>{unreadNotifications}</Text>
                <Text style={styles.metricLabel}>Unread Alerts</Text>
              </View>
            </View>
            {isCommandRole && opsMetrics ? (
              <View style={styles.metricsRow}>
                <View style={styles.metricBox}>
                  <Text style={styles.metricValue}>{opsMetrics.atRisk}</Text>
                  <Text style={styles.metricLabel}>At Risk SLA</Text>
                </View>
                <View style={[styles.metricBox, opsMetrics.breached > 0 && styles.metricBoxAccent]}>
                  <Text style={styles.metricValue}>{opsMetrics.breached}</Text>
                  <Text style={styles.metricLabel}>Breached SLA</Text>
                </View>
              </View>
            ) : null}
          </View>
        )}

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => router.push('/(tabs)/submit')}
            style={swissStyles.primaryButton}
          >
            <Text style={swissStyles.primaryButtonText}>+ Report Issue</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/(tabs)/complaints')}
            style={swissStyles.secondaryButton}
          >
            <Text style={swissStyles.secondaryButtonText}>View Issues</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/notifications')}
            style={swissStyles.secondaryButton}
          >
            <Text style={swissStyles.secondaryButtonText}>
              Alerts {unreadNotifications > 0 ? `(${unreadNotifications})` : ''}
            </Text>
          </Pressable>
        </View>
      </InfoCard>

      {DEPARTMENT_SEED_DATA.map((dept) => (
        <View key={dept.id} style={styles.deptCard}>
          <View style={styles.deptHeader}>
            <Text style={styles.deptName}>{dept.name}</Text>
            <View style={styles.deptCodeBox}>
              <Text style={styles.deptCode}>{dept.code}</Text>
            </View>
          </View>
          <Text style={styles.deptDesc}>{dept.description}</Text>
          <Text style={styles.deptSla}>SLA target: {dept.slaTargetHours}h</Text>
        </View>
      ))}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  metricsWrap: {
    gap: 10,
    marginTop: 4,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  metricBox: {
    flex: 1,
    backgroundColor: swissPalette.background,
    borderRadius: 12,
    padding: 14,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.border,
  },
  metricBoxAccent: {
    backgroundColor: swissPalette.softPurple,
    borderColor: '#D9CFFC',
  },
  metricValue: {
    fontSize: 28,
    fontWeight: '800',
    color: swissPalette.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: swissPalette.textSecondary,
    marginTop: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  deptCard: {
    backgroundColor: swissPalette.surface,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.border,
    borderRadius: swissGeometry.radiusCard,
    padding: 16,
    gap: 8,
  },
  deptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: swissPalette.border,
    paddingBottom: 8,
  },
  deptName: {
    fontSize: 15,
    fontWeight: '700',
    color: swissPalette.textPrimary,
    flex: 1,
  },
  deptCodeBox: {
    backgroundColor: swissPalette.softPurple,
    borderRadius: swissGeometry.radiusPill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  deptCode: {
    fontSize: 11,
    fontWeight: '700',
    color: swissPalette.primary,
  },
  deptDesc: { fontSize: 13, color: swissPalette.textSecondary, lineHeight: 19 },
  deptSla: {
    fontSize: 12,
    color: swissPalette.primary,
    fontWeight: '600',
  },
});
