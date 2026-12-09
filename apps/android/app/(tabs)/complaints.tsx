import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  computeSlaState,
  DEPARTMENT_SEED_DATA,
  formatSlaCountdown,
} from '@civiclens/business-logic';
import {
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  type ComplaintListItem,
  type ComplaintPriority,
  type ComplaintStatus,
  type PaginatedResult,
  type SlaState,
} from '@civiclens/types';
import { ErrorBanner, InfoCard, ScreenShell } from '../../src/components/ScreenShell';
import { useAuth } from '../../src/context/AuthContext';
import { getAndroidApiClient } from '../../src/lib/api';
import { swissGeometry, swissPalette, swissStyles } from '../../src/theme/swiss';

const SLA_FILTER_CHIPS: Array<{ value: SlaState | 'all'; label: string }> = [
  { value: 'all', label: 'ALL SLA' },
  { value: 'breached', label: 'BREACHED' },
  { value: 'at_risk', label: 'AT RISK' },
  { value: 'on_track', label: 'ON TRACK' },
  { value: 'resolved_within_sla', label: 'IN SLA' },
  { value: 'resolved_after_sla', label: 'LATE RESOLVED' },
];

export default function ComplaintsListScreen() {
  const router = useRouter();
  const { role, departmentMemberships } = useAuth();
  const isCommandRole = role === 'department_officer' || role === 'administrator';

  const [scope, setScope] = useState<'auto' | 'mine'>('auto');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<ComplaintPriority | 'all'>('all');
  const [slaFilter, setSlaFilter] = useState<SlaState | 'all'>('all');
  const [departmentIdFilter, setDepartmentIdFilter] = useState<string>('');
  const [queueFilter, setQueueFilter] = useState<'all' | 'mine' | 'unassigned' | 'escalated'>(
    'all',
  );
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PaginatedResult<ComplaintListItem> | null>(null);

  const visibleDepartments =
    role === 'administrator'
      ? DEPARTMENT_SEED_DATA
      : DEPARTMENT_SEED_DATA.filter((d) =>
          departmentMemberships.some((m) => m.isActive && m.departmentId === d.id),
        );

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    try {
      const api = getAndroidApiClient();
      const data = await api.listComplaints({
        search: search.trim() || undefined,
        scope,
        status: statusFilter,
        priority: priorityFilter,
        slaStatus: slaFilter,
        departmentId: departmentIdFilter || undefined,
        assignedToMe: isCommandRole && queueFilter === 'mine' ? true : undefined,
        unassignedOnly: isCommandRole && queueFilter === 'unassigned' ? true : undefined,
        escalatedOnly: isCommandRole && queueFilter === 'escalated' ? true : undefined,
        page,
        pageSize: 10,
        sortBy: slaFilter === 'breached' || slaFilter === 'at_risk' ? 'slaDueAt' : 'createdAt',
        sortOrder: slaFilter === 'breached' || slaFilter === 'at_risk' ? 'asc' : 'desc',
      });
      setResult(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load complaints.');
    } finally {
      setLoading(false);
    }
  }, [
    departmentIdFilter,
    isCommandRole,
    page,
    priorityFilter,
    queueFilter,
    scope,
    search,
    slaFilter,
    statusFilter,
  ]);

  useEffect(() => {
    void loadComplaints();
  }, [loadComplaints]);

  return (
    <ScreenShell
      sectionCode={isCommandRole ? 'OPS // QUEUE' : 'CITIZEN // TRACK'}
      title={role === 'citizen' ? 'My Complaints' : 'Operational Queue'}
      subtitle="Live PostgreSQL SLA triage, priority, escalation & status filters"
    >
      {isCommandRole ? (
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

      <InfoCard numberTag="01 // TRIAGE FILTERS" title="Search, SLA & Priority Filters">
        <TextInput
          style={styles.input}
          value={search}
          onChangeText={(txt) => {
            setSearch(txt);
            setPage(1);
          }}
          placeholder="Search reference CL-..., title, ward..."
        />

        {isCommandRole && scope === 'auto' ? (
          <>
            <Text style={styles.filterHeader}>QUEUE SLICE</Text>
            <View style={styles.chipWrap}>
              {(
                [
                  { value: 'all', label: 'All Tickets' },
                  { value: 'mine', label: 'Assigned To Me' },
                  { value: 'unassigned', label: 'Unassigned' },
                  { value: 'escalated', label: 'Escalated' },
                ] as const
              ).map((q) => {
                const active = queueFilter === q.value;
                return (
                  <Pressable
                    key={q.value}
                    onPress={() => {
                      setQueueFilter(q.value);
                      setPage(1);
                    }}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {q.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {isCommandRole && visibleDepartments.length > 1 && scope === 'auto' ? (
          <>
            <Text style={styles.filterHeader}>DEPARTMENT</Text>
            <View style={styles.chipWrap}>
              <Pressable
                onPress={() => {
                  setDepartmentIdFilter('');
                  setPage(1);
                }}
                style={[styles.chip, departmentIdFilter === '' && styles.chipActive]}
              >
                <Text style={[styles.chipText, departmentIdFilter === '' && styles.chipTextActive]}>
                  All Depts
                </Text>
              </Pressable>
              {visibleDepartments.map((dept) => {
                const active = departmentIdFilter === dept.id;
                return (
                  <Pressable
                    key={dept.id}
                    onPress={() => {
                      setDepartmentIdFilter(dept.id);
                      setPage(1);
                    }}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {dept.code}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        <Text style={styles.filterHeader}>SLA COMPLIANCE</Text>
        <View style={styles.chipWrap}>
          {SLA_FILTER_CHIPS.map((s) => {
            const active = slaFilter === s.value;
            return (
              <Pressable
                key={s.value}
                onPress={() => {
                  setSlaFilter(s.value);
                  setPage(1);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.filterHeader}>PRIORITY</Text>
        <View style={styles.chipWrap}>
          {(['all', ...COMPLAINT_PRIORITIES] as const).map((pr) => {
            const active = priorityFilter === pr;
            return (
              <Pressable
                key={pr}
                onPress={() => {
                  setPriorityFilter(pr);
                  setPage(1);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {pr === 'all' ? 'All Priorities' : pr}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.filterHeader}>STATUS</Text>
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
          {result.items.map((item) => {
            const slaEval = computeSlaState({
              status: item.complaint.status,
              createdAt: item.complaint.createdAt,
              slaDueAt: item.complaint.slaDueAt,
              resolvedAt: item.complaint.resolvedAt,
              updatedAt: item.complaint.updatedAt,
              slaTargetHours: item.department.slaTargetHours,
            });
            const escLevel = item.complaint.escalationLevel ?? 0;

            return (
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
                <View style={styles.badgeRow}>
                  <Text
                    style={[
                      styles.slaBadge,
                      (slaEval.state === 'breached' || slaEval.state === 'at_risk') &&
                        styles.slaBadgeUrgent,
                    ]}
                  >
                    {formatSlaCountdown(slaEval)}
                  </Text>
                  {escLevel > 0 ? <Text style={styles.overdueText}>ESC L{escLevel}</Text> : null}
                </View>
                <Text style={styles.assigneeText}>
                  Assignee: {item.currentAssigneeName ?? 'Unassigned'}
                </Text>
              </Pressable>
            );
          })}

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
  filterHeader: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
    color: swissPalette.black,
    marginTop: 4,
  },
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
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 2 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: swissPalette.black,
    opacity: 0.85,
  },
  slaBadge: {
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
    color: swissPalette.black,
    backgroundColor: swissPalette.muted,
    borderWidth: 1,
    borderColor: swissPalette.black,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  slaBadgeUrgent: {
    backgroundColor: swissPalette.red,
  },
  overdueText: {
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
