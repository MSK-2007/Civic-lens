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
import { swissGeometry, swissPalette, swissStyles } from '../../src/theme/swiss';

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
        <ActivityIndicator size="large" color={swissPalette.red} />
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
  input: swissStyles.input,
  chipWrap: swissStyles.chipWrap,
  chip: swissStyles.chip,
  chipActive: swissStyles.chipActive,
  chipText: swissStyles.chipText,
  chipTextActive: swissStyles.chipTextActive,
  refreshBtn: swissStyles.secondaryButton,
  refreshBtnText: swissStyles.secondaryButtonText,
  list: { gap: 12, paddingBottom: 24 },
  itemCard: {
    backgroundColor: swissPalette.white,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.black,
    borderRadius: 0,
    padding: 14,
    gap: 6,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: swissPalette.black,
    paddingBottom: 6,
  },
  refText: { fontSize: 12, fontWeight: '900', letterSpacing: 1, color: swissPalette.black },
  deptBadge: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
    color: swissPalette.black,
    backgroundColor: swissPalette.muted,
    borderWidth: 2,
    borderColor: swissPalette.black,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 0,
  },
  itemTitle: { fontSize: 15, fontWeight: '800', color: swissPalette.black },
  metaRow: { flexDirection: 'row', gap: 14, marginTop: 2 },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: swissPalette.black,
    opacity: 0.85,
  },
  overdueText: {
    alignSelf: 'flex-start',
    fontSize: 10,
    color: swissPalette.black,
    backgroundColor: swissPalette.red,
    borderWidth: 1,
    borderColor: swissPalette.black,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  assigneeText: { fontSize: 11, fontWeight: '600', color: swissPalette.black, opacity: 0.75 },
  paginationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
  },
  pageBtn: swissStyles.secondaryButton,
  pageBtnDisabled: swissStyles.buttonDisabled,
  pageBtnText: swissStyles.secondaryButtonText,
  pageInfo: { fontSize: 11, fontWeight: '800', color: swissPalette.black },
});
