import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { DEPARTMENT_SEED_DATA } from '@civiclens/business-logic';
import { ErrorBanner, InfoCard, ScreenShell } from '../../src/components/ScreenShell';
import { useAuth } from '../../src/context/AuthContext';
import { getAndroidApiClient } from '../../src/lib/api';

export default function AndroidHomeScreen() {
  const router = useRouter();
  const { user, role, departmentMemberships } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [totalComplaints, setTotalComplaints] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const loadSummary = useCallback(async () => {
    try {
      const api = getAndroidApiClient();
      const [complaintsRes, notificationsRes] = await Promise.all([
        api.listComplaints({ page: 1, pageSize: 1 }),
        api.listNotifications({ unreadOnly: true, page: 1, pageSize: 1 }),
      ]);
      setTotalComplaints(complaintsRes.total);
      setUnreadNotifications(notificationsRes.unreadCount);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch live dashboard summary.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  return (
    <ScreenShell
      title="CivicLens Mobile"
      subtitle={`Signed in as ${user?.fullName ?? 'User'} (${role ?? 'citizen'})`}
    >
      {error ? <ErrorBanner message={error} /> : null}

      <InfoCard
        title="Live Operations Overview"
        description={
          role === 'department_officer'
            ? `Assigned to ${departmentMemberships.length} department(s)`
            : 'Real-time CivicLens backend connected via SecureStore authentication'
        }
      >
        {loading ? (
          <ActivityIndicator size="small" color="#1D4ED8" />
        ) : (
          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{totalComplaints}</Text>
              <Text style={styles.metricLabel}>
                {role === 'citizen' ? 'My Complaints' : 'Scoped Queue'}
              </Text>
            </View>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>{unreadNotifications}</Text>
              <Text style={styles.metricLabel}>Unread Alerts</Text>
            </View>
          </View>
        )}

        <View style={styles.actionsRow}>
          <Pressable onPress={() => router.push('/(tabs)/submit')} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>+ Report Issue</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/(tabs)/complaints')}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>View Issues</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/notifications')} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>
              Alerts {unreadNotifications > 0 ? `(${unreadNotifications})` : ''}
            </Text>
          </Pressable>
        </View>
      </InfoCard>

      {DEPARTMENT_SEED_DATA.map((dept) => (
        <View key={dept.id} style={styles.deptCard}>
          <View style={styles.deptHeader}>
            <Text style={styles.deptName}>{dept.name}</Text>
            <Text style={styles.deptCode}>{dept.code}</Text>
          </View>
          <Text style={styles.deptDesc}>{dept.description}</Text>
          <Text style={styles.deptSla}>SLA Target: {dept.slaTargetHours} hours</Text>
        </View>
      ))}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  metricsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  metricBox: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metricValue: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  metricLabel: { fontSize: 12, color: '#475569', marginTop: 2 },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  primaryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  secondaryButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  secondaryButtonText: { color: '#0F172A', fontWeight: '600', fontSize: 13 },
  deptCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 14,
    gap: 6,
  },
  deptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  deptName: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  deptCode: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  deptDesc: { fontSize: 13, color: '#475569' },
  deptSla: { fontSize: 12, color: '#64748B', fontWeight: '500' },
});
