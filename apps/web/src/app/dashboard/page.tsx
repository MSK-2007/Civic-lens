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
  const nowIso = new Date().toISOString();
  const [{ data: activeRows }, overdueRes] = await Promise.all([
    supabase.from('complaints').select('department_id, status, priority').neq('status', 'Resolved'),
    supabase
      .from('complaints')
      .select('id', { count: 'exact', head: true })
      .neq('status', 'Resolved')
      .lt('sla_due_at', nowIso),
  ]);

  const openCountByDept = new Map<string, number>();
  let totalOpen = 0;
  let criticalOrHigh = 0;
  const overdueCount = overdueRes.count ?? 0;

  for (const row of activeRows ?? []) {
    openCountByDept.set(row.department_id, (openCountByDept.get(row.department_id) ?? 0) + 1);
    totalOpen += 1;
    if (row.priority === 'Critical' || row.priority === 'High') {
      criticalOrHigh += 1;
    }
  }

  return (
    <CommandShell
      title="Central Command Dashboard"
      subtitle={`${session.user.fullName} • ROLE: ${session.user.role}`}
      badgeLabel={session.user.role === 'administrator' ? 'Central Command' : 'Officer Command'}
    >
      <div className="mx-auto max-w-7xl space-y-8">
        <SectionHeader
          number="01"
          title="Command Overview & Department Authorization"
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
                <CardTitle>Authorized Department Matrix</CardTitle>
                <CardDescription>
                  Click any authorized jurisdiction below to inspect queue distribution and SLA
                  targets.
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
                        <TableHead>SLA Target</TableHead>
                        <TableHead>Open Issues</TableHead>
                        <TableHead>Access</TableHead>
                        <TableHead>Workspace</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {authorizedDepartments.map((dept) => (
                        <TableRow key={dept.id}>
                          <TableCell className="font-mono text-xs font-black">
                            {dept.code}
                          </TableCell>
                          <TableCell className="font-bold">{dept.name}</TableCell>
                          <TableCell className="font-mono text-xs">
                            {dept.slaTargetHours}h
                          </TableCell>
                          <TableCell className="font-mono text-base font-black">
                            {openCountByDept.get(dept.id) ?? 0}
                          </TableCell>
                          <TableCell>
                            <Badge variant="info">Authorized</Badge>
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
                      ))}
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
                <CardDescription>Visible queue summary across authorized units</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4">
                  <div className="swiss-label text-[#000000]/75">Authorized Departments</div>
                  <div className="swiss-stat mt-1">{authorizedDepartments.length}</div>
                </div>
                <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4">
                  <div className="swiss-label text-[#000000]/75">Total Open Queue</div>
                  <div className="swiss-stat mt-1">{totalOpen}</div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border-2 border-[#000000] bg-[#000000] p-3.5 text-[#FFFFFF]">
                    <div className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#FFFFFF]/75 uppercase">
                      Critical / High
                    </div>
                    <div className="mt-1 text-2xl font-black tabular-nums">{criticalOrHigh}</div>
                  </div>
                  <div className="border-2 border-[#000000] bg-[#FF3000] p-3.5 text-[#000000]">
                    <div className="font-mono text-[10px] font-black tracking-[0.14em] uppercase">
                      SLA Overdue
                    </div>
                    <div className="mt-1 text-2xl font-black tabular-nums">{overdueCount}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {authorizedDepartments.length > 0 ? (
          <ComplaintDirectoryView
            mode={session.user.role === 'administrator' ? 'admin' : 'officer'}
            detailBasePath="/dashboard/complaints"
            title="Active Departmental Queue"
            description="Unified view of real complaints across all departments authorized for your session."
          />
        ) : null}
      </div>
    </CommandShell>
  );
}
