import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  COMPLAINT_STATUSES,
  type ComplaintListItem,
  type ComplaintStatus,
  type PaginatedResult,
} from '@civiclens/types';
import { ErrorBanner, InfoCard, ScreenShell } from '../../src/components/ScreenShell';
import { useAuth } from '../../src/context/AuthContext';
import { getAndroidApiClient } from '../../src/lib/api';

export default function ComplaintsListScreen() {
  const router = useRouter();
  const { role } = useAuth();
  const [scope, setScope] = useState<'auto' | 'mine'>('auto');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PaginatedResult<ComplaintListItem> | null>(null);

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    try {
      const api = getAndroidApiClient();
      const data = await api.listComplaints({
        search: search.trim() || undefined,
        scope,
        status: statusFilter,
        page,
        pageSize: 10,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });
      setResult(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load complaints.');
    } finally {
      setLoading(false);
    }
  }, [page, scope, search, statusFilter]);

  useEffect(() => {
    void loadComplaints();
  }, [loadComplaints]);

  return (
    <ScreenShell
      title={role === 'citizen' ? 'My Complaints' : 'Complaints Queue'}
      subtitle="Live PostgreSQL search, status filtering & tracking"
    >
      {role !== 'citizen' ? (
        <View style={styles.scopeRow}>
          <Pressable
            onPress={() => {
              setScope('auto');
              setPage(1);
            }}
            style={[styles.chip, scope === 'auto' && styles.chipActive]}
          >
            <Text style={[styles.chipText, scope === 'auto' && styles.chipTextActive]}>
              {role === 'administrator' ? 'All Departments' : 'My Department Queue'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setScope('mine');
              setPage(1);
            }}
            style={[styles.chip, scope === 'mine' && styles.chipActive]}
          >
            <Text style={[styles.chipText, scope === 'mine' && styles.chipTextActive]}>
              My Submitted Reports
            </Text>
          </Pressable>
        </View>
      ) : null}

      <InfoCard title="Search & Filter">
        <TextInput
          style={styles.input}
          value={search}
          onChangeText={(txt) => {
            setSearch(txt);
            setPage(1);
          }}
          placeholder="Search reference CL-..., title, ward..."
        />
        <View style={styles.chipWrap}>
          {(['all', ...COMPLAINT_STATUSES] as const).map((st) => {
            const active = statusFilter === st;
            return (
              <Pressable
                key={st}
                onPress={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {st === 'all' ? 'All' : st}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable onPress={() => void loadComplaints()} style={styles.refreshBtn}>
          <Text style={styles.refreshBtnText}>Refresh List</Text>
        </Pressable>
      </InfoCard>

      {error ? <ErrorBanner message={error} /> : null}

      {loading ? (
        <ActivityIndicator size="large" color="#1D4ED8" />
      ) : !result || result.items.length === 0 ? (
        <InfoCard
          title="No Complaints Found"
          description="Try clearing search filters or submit a new civic issue."
        />
      ) : (
        <View style={styles.list}>
          {result.items.map((item) => (
            <Pressable
              key={item.complaint.id}
              onPress={() => router.push(`/complaints/${item.complaint.id}`)}
              style={styles.itemCard}
            >
              <View style={styles.itemHeader}>
                <Text style={styles.refText}>{item.complaint.referenceNumber}</Text>
                <Text style={styles.deptBadge}>{item.department.code}</Text>
              </View>
              <Text style={styles.itemTitle}>{item.complaint.title}</Text>
              <View style={styles.metaRow}>
                <Text style={styles.statusText}>Status: {item.complaint.status}</Text>
                <Text style={styles.statusText}>Priority: {item.complaint.priority}</Text>
              </View>
              {item.isSlaOverdue ? <Text style={styles.overdueText}>SLA Overdue</Text> : null}
              <Text style={styles.assigneeText}>
                Assignee: {item.currentAssigneeName ?? 'Unassigned'}
              </Text>
            </Pressable>
          ))}

          <View style={styles.paginationRow}>
            <Pressable
              disabled={result.page <= 1}
              onPress={() => setPage((p) => Math.max(1, p - 1))}
              style={[styles.pageBtn, result.page <= 1 && styles.pageBtnDisabled]}
            >
              <Text style={styles.pageBtnText}>Previous</Text>
            </Pressable>
            <Text style={styles.pageInfo}>
              Page {result.page} / {result.totalPages} ({result.total})
            </Text>
            <Pressable
              disabled={result.page >= result.totalPages}
              onPress={() => setPage((p) => p + 1)}
              style={[styles.pageBtn, result.page >= result.totalPages && styles.pageBtnDisabled]}
            >
              <Text style={styles.pageBtnText}>Next</Text>
            </Pressable>
          </View>
        </View>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  scopeRow: { flexDirection: 'row', gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#FFFFFF',
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#F8FAFC',
  },
  chipActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  chipText: { fontSize: 12, color: '#0F172A' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  refreshBtn: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#1D4ED8',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  refreshBtnText: { color: '#1D4ED8', fontWeight: '600', fontSize: 13 },
  list: { gap: 12, paddingBottom: 24 },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 14,
    gap: 4,
  },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  deptBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  itemTitle: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  metaRow: { flexDirection: 'row', gap: 14, marginTop: 2 },
  statusText: { fontSize: 12, color: '#475569' },
  overdueText: { fontSize: 12, color: '#B91C1C', fontWeight: '700' },
  assigneeText: { fontSize: 12, color: '#64748B' },
  paginationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
  },
  pageBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  pageBtnDisabled: { opacity: 0.4 },
  pageBtnText: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  pageInfo: { fontSize: 12, color: '#475569' },
});
