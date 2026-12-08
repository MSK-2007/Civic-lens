import Link from 'next/link';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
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
  const { data: activeRows } = await supabase
    .from('complaints')
    .select('department_id, status')
    .neq('status', 'Resolved');

  const openCountByDept = new Map<string, number>();
  for (const row of activeRows ?? []) {
    openCountByDept.set(row.department_id, (openCountByDept.get(row.department_id) ?? 0) + 1);
  }

  return (
    <CommandShell
      title="Central Command Dashboard"
      subtitle={`Signed in as ${session.user.fullName} (${session.user.role})`}
      badgeLabel={session.user.role === 'administrator' ? 'Central Command' : 'Officer Command'}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Authorized Department Dashboards</CardTitle>
            <CardDescription>
              {session.user.role === 'administrator'
                ? 'Administrators can access all six municipal department dashboards.'
                : 'Officers can access only departments explicitly assigned to their account.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {authorizedDepartments.length === 0 ? (
              <p className="text-sm text-[var(--cl-text-muted)]">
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
                    <TableHead>Status</TableHead>
                    <TableHead>Workspace</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {authorizedDepartments.map((dept) => (
                    <TableRow key={dept.id}>
                      <TableCell className="font-mono text-xs">{dept.code}</TableCell>
                      <TableCell className="font-medium">{dept.name}</TableCell>
                      <TableCell>{dept.slaTargetHours}h</TableCell>
                      <TableCell className="font-semibold">
                        {openCountByDept.get(dept.id) ?? 0}
                      </TableCell>
                      <TableCell>
                        <Badge variant="info">Authorized</Badge>
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/dashboard/${dept.slug}`}
                          className="font-medium text-[var(--cl-primary)] hover:underline"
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
