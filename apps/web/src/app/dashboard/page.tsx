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
      title="Central Command Dashboard"
      subtitle={`${session.user.fullName} • ROLE: ${session.user.role}`}
      badgeLabel={session.user.role === 'administrator' ? 'Central Command' : 'Officer Command'}
    >
      <div className="mx-auto max-w-7xl space-y-8">
        <SectionHeader
          number="01"
          title="Command Overview & Server SLA Telemetry"
          subtitle={
            session.user.role === 'administrator'
              ? 'Administrator session authorized across all six municipal department workspaces.'
              : 'Department officer session restricted to assigned department memberships.'
          }
        />

        {/* Asymmetric 8 / 4 Operational Telemetry Split */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <Card>
              <CardHeader>
                <CardTitle>01 // Authorized Department Matrix</CardTitle>
                <CardDescription>
                  Server-aggregated SLA health and open backlog across authorized jurisdictions.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {authorizedDepartments.length === 0 ? (
                  <p className="border-2 border-[#000000] bg-[#F2F2F2] p-4 text-sm font-medium text-[#000000]">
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
                            <TableCell className="font-mono text-xs font-black">
                              {dept.code}
                            </TableCell>
                            <TableCell className="font-bold">
                              {dept.name}
                              <div className="font-mono text-[11px] font-normal text-[#000000]/75">
                                SLA {dept.slaTargetHours}H • {rowStat?.unassigned ?? 0} unassigned
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-base font-black tabular-nums">
                              {rowStat?.open ?? 0}
                            </TableCell>
                            <TableCell>
                              {(rowStat?.atRisk ?? 0) > 0 ? (
                                <Badge variant="warning">{rowStat?.atRisk ?? 0} At Risk</Badge>
                              ) : (
                                <span className="font-mono text-xs font-bold">0</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {(rowStat?.breached ?? 0) > 0 ? (
                                <Badge variant="urgent">{rowStat?.breached ?? 0} Breached</Badge>
                              ) : (
                                <span className="font-mono text-xs font-bold">0</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Link
                                href={`/dashboard/${dept.slug}`}
                                className="cl-focusable font-mono text-xs font-black text-[#000000] uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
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
            <Card pattern="grid" muted>
              <CardHeader>
                <CardTitle>SLA & Priority Radar</CardTitle>
                <CardDescription>Authoritative PostgreSQL UTC telemetry</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="border-2 border-[#000000] bg-[#FFFFFF] p-3.5">
                    <div className="swiss-label text-[#000000]/75">Open Queue</div>
                    <div className="mt-1 text-2xl font-black tabular-nums">{totalOpen}</div>
                  </div>
                  <div className="border-2 border-[#000000] bg-[#FFFFFF] p-3.5">
                    <div className="swiss-label text-[#000000]/75">Escalated</div>
                    <div className="mt-1 text-2xl font-black tabular-nums">{escalatedCount}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border-2 border-[#000000] bg-[#F2F2F2] p-3.5">
                    <div className="swiss-label text-[#000000]">At Risk SLA</div>
                    <div className="mt-1 text-2xl font-black tabular-nums">{atRiskCount}</div>
                  </div>
                  <div className="border-2 border-[#000000] bg-[#FF3000] p-3.5 text-[#000000]">
                    <div className="font-mono text-[10px] font-black tracking-[0.14em] uppercase">
                      SLA Breached
                    </div>
                    <div className="mt-1 text-2xl font-black tabular-nums">{breachedCount}</div>
                  </div>
                </div>
                <div className="border-2 border-[#000000] bg-[#000000] p-3.5 text-[#FFFFFF]">
                  <div className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#FFFFFF]/75 uppercase">
                    Critical / High Queue & Compliance
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-xl font-black tabular-nums">{criticalOrHigh} URGENT</span>
                    <span className="font-mono text-xs font-bold text-[#FF3000]">
                      {metrics?.resolvedWithinSla ?? 0} IN / {metrics?.resolvedAfterSla ?? 0} LATE
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* 02 // Officer Capacity & Workload Matrix */}
        {workloads.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>02 // Department Officer Workload Matrix</CardTitle>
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
                      <TableCell className="font-bold">
                        {w.fullName}
                        {w.isPrimary ? (
                          <span className="ml-2 border border-[#000000] bg-[#F2F2F2] px-1 py-0.5 font-mono text-[10px] uppercase">
                            PRIMARY
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant="neutral">{w.departmentCode}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-sm font-black tabular-nums">
                        {w.activeCount}
                      </TableCell>
                      <TableCell>
                        {w.overdueCount > 0 ? (
                          <Badge variant="urgent">{w.overdueCount} Overdue</Badge>
                        ) : (
                          <span className="font-mono text-xs font-bold">0</span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-sm font-bold tabular-nums">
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
            title="03 // Priority Operational Queue"
            description="Filter by SLA state, escalations, department, or batch-assign up to 20 tickets atomically."
          />
        ) : null}
      </div>
    </CommandShell>
  );
}
