import Link from 'next/link';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SectionHeader,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@civiclens/design-system';
import { canAccessDepartmentDashboard, DEPARTMENT_SEED_DATA } from '@civiclens/business-logic';
import type { CommandOperationalMetrics, OfficerWorkloadSummary } from '@civiclens/types';
import { CommandShell } from '@/components/PortalShells';
import { ComplaintDirectoryView } from '@/components/ComplaintWorkflowViews';
import { createRequestSupabaseClient } from '@/lib/api-handler';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function CentralCommandDashboardPage() {
  const session = await requireServerPageAccess({
    allowedRoles: ['department_officer', 'administrator'],
    redirectTo: '/dashboard',
  });

  const authorizedDepartments = DEPARTMENT_SEED_DATA.filter((dept) =>
    canAccessDepartmentDashboard(session.authContext, dept.id),
  );

  const supabase = await createRequestSupabaseClient();
  const [metricsRes, workloadsRes] = await Promise.all([
    Promise.resolve(
      supabase.rpc('get_command_operational_metrics', { p_department_id: null }),
    ).catch(() => ({ data: null })),
    Promise.resolve(
      supabase.rpc('get_department_officer_workloads', { p_department_id: null }),
    ).catch(() => ({ data: null })),
  ]);

  const metrics = (metricsRes.data ?? null) as CommandOperationalMetrics | null;
  const workloads = (Array.isArray(workloadsRes.data)
    ? workloadsRes.data
    : []) as unknown as OfficerWorkloadSummary[];

  const deptMetricMap = new Map((metrics?.byDepartment ?? []).map((d) => [d.departmentId, d]));
  const totalOpen = metrics?.open ?? 0;
  const atRiskCount = metrics?.atRisk ?? 0;
  const breachedCount = metrics?.breached ?? 0;
  const escalatedCount = metrics?.escalated ?? 0;
  const criticalOrHigh = (metrics?.byPriority?.Critical ?? 0) + (metrics?.byPriority?.High ?? 0);

  return (
    <CommandShell
      title="Operations Dashboard"
      subtitle={`${session.user.fullName} • ${session.user.role === 'administrator' ? 'Administrator' : 'Department Officer'}`}
      badgeLabel={session.user.role === 'administrator' ? 'Administrator' : 'Officer'}
    >
      <div className="mx-auto max-w-7xl space-y-8">
        <SectionHeader
          title="Operations & SLA Overview"
          subtitle={
            session.user.role === 'administrator'
              ? 'Full visibility across all six municipal departments.'
              : 'Scoped to your assigned municipal departments.'
          }
        />

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <Card>
              <CardHeader>
                <CardTitle>Departments</CardTitle>
                <CardDescription>
                  Live SLA health and open complaint counts by department.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {authorizedDepartments.length === 0 ? (
                  <p className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-4 text-sm text-[#73788C]">
                    No active departments are currently assigned to your officer account. Contact an
                    administrator.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Code</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead>Open</TableHead>
                        <TableHead>At Risk</TableHead>
                        <TableHead>Breached</TableHead>
                        <TableHead>Workspace</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {authorizedDepartments.map((dept) => {
                        const rowStat = deptMetricMap.get(dept.id);
                        return (
                          <TableRow key={dept.id}>
                            <TableCell>
                              <Badge variant="purple">{dept.code}</Badge>
                            </TableCell>
                            <TableCell className="font-semibold text-[#20243A]">
                              {dept.name}
                              <div className="text-xs font-normal text-[#73788C]">
                                SLA {dept.slaTargetHours}h • {rowStat?.unassigned ?? 0} unassigned
                              </div>
                            </TableCell>
                            <TableCell className="font-bold tabular-nums text-[#20243A]">
                              {rowStat?.open ?? 0}
                            </TableCell>
                            <TableCell>
                              {(rowStat?.atRisk ?? 0) > 0 ? (
                                <Badge variant="warning">{rowStat?.atRisk ?? 0} At Risk</Badge>
                              ) : (
                                <span className="text-xs font-medium text-[#73788C]">0</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {(rowStat?.breached ?? 0) > 0 ? (
                                <Badge variant="urgent">{rowStat?.breached ?? 0} Breached</Badge>
                              ) : (
                                <span className="text-xs font-medium text-[#73788C]">0</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Link
                                href={`/dashboard/${dept.slug}`}
                                className="cl-focusable text-xs font-semibold text-[#6C4CF1] hover:underline"
                              >
                                Open →
                              </Link>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4 lg:col-span-4">
            <Card>
              <CardHeader>
                <CardTitle>SLA & Priority Summary</CardTitle>
                <CardDescription>Live queue health metrics</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3.5">
                    <div className="text-xs font-semibold text-[#73788C]">Open Queue</div>
                    <div className="mt-1 text-2xl font-bold tabular-nums text-[#20243A]">
                      {totalOpen}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E8EAF2] bg-[#EEE9FF] p-3.5">
                    <div className="text-xs font-semibold text-[#6C4CF1]">Escalated</div>
                    <div className="mt-1 text-2xl font-bold tabular-nums text-[#6C4CF1]">
                      {escalatedCount}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#F3D7A5] bg-[#FFF3DF] p-3.5">
                    <div className="text-xs font-semibold text-[#A66300]">At Risk SLA</div>
                    <div className="mt-1 text-2xl font-bold tabular-nums text-[#A66300]">
                      {atRiskCount}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#F5C2C4] bg-[#FEECEC] p-3.5">
                    <div className="text-xs font-semibold text-[#B4232A]">SLA Breached</div>
                    <div className="mt-1 text-2xl font-bold tabular-nums text-[#B4232A]">
                      {breachedCount}
                    </div>
                  </div>
                </div>
                <div className="rounded-xl bg-gradient-to-br from-[#6C4CF1] to-[#3985F7] p-4 text-white">
                  <div className="text-xs font-medium text-white/80">
                    Critical / High Queue & Compliance
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="text-xl font-bold tabular-nums">{criticalOrHigh} Urgent</span>
                    <span className="text-xs font-semibold text-white/90">
                      {metrics?.resolvedWithinSla ?? 0} on time / {metrics?.resolvedAfterSla ?? 0}{' '}
                      late
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {workloads.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>Officer Workload Overview</CardTitle>
              <CardDescription>
                Active assigned queue load, SLA overdue tickets, and 30-day resolution volume.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Officer</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Active Assigned</TableHead>
                    <TableHead>SLA Breached</TableHead>
                    <TableHead>Resolved (30d)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {workloads.slice(0, 12).map((w) => (
                    <TableRow key={`${w.departmentId}-${w.userId}`}>
                      <TableCell className="font-semibold text-[#20243A]">
                        {w.fullName}
                        {w.isPrimary ? (
                          <span className="ml-2 rounded-full bg-[#EEE9FF] px-2 py-0.5 text-[11px] font-semibold text-[#6C4CF1]">
                            Primary
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant="neutral">{w.departmentCode}</Badge>
                      </TableCell>
                      <TableCell className="font-bold tabular-nums text-[#20243A]">
                        {w.activeCount}
                      </TableCell>
                      <TableCell>
                        {w.overdueCount > 0 ? (
                          <Badge variant="urgent">{w.overdueCount} Overdue</Badge>
                        ) : (
                          <span className="text-xs font-medium text-[#73788C]">0</span>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold tabular-nums text-[#20243A]">
                        {w.resolved30dCount}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}

        {authorizedDepartments.length > 0 ? (
          <ComplaintDirectoryView
            mode={session.user.role === 'administrator' ? 'admin' : 'officer'}
            detailBasePath="/dashboard/complaints"
            title="Priority Complaint Queue"
            description="Filter by SLA state, escalations, department, or batch-assign up to 20 tickets atomically."
          />
        ) : null}
      </div>
    </CommandShell>
  );
}
