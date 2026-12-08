import Link from 'next/link';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@civiclens/design-system';
import { CommandShell } from '@/components/PortalShells';
import { createRequestSupabaseClient } from '@/lib/api-handler';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function AdminPortalPage() {
  const session = await requireServerPageAccess({
    allowedRoles: ['administrator'],
    redirectTo: '/admin',
  });

  const supabase = await createRequestSupabaseClient();
  const nowIso = new Date().toISOString();
  const [totalRes, unassignedRes, overdueRes] = await Promise.all([
    supabase.from('complaints').select('id', { count: 'exact', head: true }),
    supabase
      .from('complaints')
      .select('id', { count: 'exact', head: true })
      .is('current_assignee_id', null)
      .neq('status', 'Resolved'),
    supabase
      .from('complaints')
      .select('id', { count: 'exact', head: true })
      .neq('status', 'Resolved')
      .lt('sla_due_at', nowIso),
  ]);

  const totalComplaints = totalRes.count ?? 0;
  const unassignedCount = unassignedRes.count ?? 0;
  const overdueCount = overdueRes.count ?? 0;

  return (
    <CommandShell
      title="Administrator Portal"
      subtitle={`Signed in as ${session.user.fullName} (${session.user.email})`}
      badgeLabel="Administrator"
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Governance, Oversight & Complaint Management</CardTitle>
                <CardDescription>
                  Server-verified administrator session backed by PostgreSQL RLS and append-only
                  audit logging.
                </CardDescription>
              </div>
              <Badge variant="urgent">administrator</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3 text-sm">
              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="text-xs uppercase text-[var(--cl-text-muted)]">
                  Total Complaints
                </div>
                <div className="mt-1 text-2xl font-bold">{totalComplaints}</div>
              </div>
              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="text-xs uppercase text-[var(--cl-text-muted)]">Open Unassigned</div>
                <div className="mt-1 text-2xl font-bold">{unassignedCount}</div>
              </div>
              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="text-xs uppercase text-[var(--cl-text-muted)]">SLA Overdue</div>
                <div className="mt-1 text-2xl font-bold text-[var(--cl-urgent)]">
                  {overdueCount}
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="font-semibold">All Complaints</div>
                <p className="mt-1 text-xs text-[var(--cl-text-muted)]">
                  Monitor SLAs, reassign stalled tickets, and intervene across all six departments.
                </p>
                <Link
                  href="/admin/complaints"
                  className="mt-3 inline-block font-semibold text-[var(--cl-primary)] hover:underline"
                >
                  Open Complaints Oversight →
                </Link>
              </div>

              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="font-semibold">User Management</div>
                <p className="mt-1 text-xs text-[var(--cl-text-muted)]">
                  Search accounts, change roles, and activate or suspend access.
                </p>
                <Link
                  href="/admin/users"
                  className="mt-3 inline-block font-semibold text-[var(--cl-primary)] hover:underline"
                >
                  Open Users Directory →
                </Link>
              </div>

              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="font-semibold">Officer Assignments</div>
                <p className="mt-1 text-xs text-[var(--cl-text-muted)]">
                  Manage active department officers and department memberships.
                </p>
                <Link
                  href="/admin/officers"
                  className="mt-3 inline-block font-semibold text-[var(--cl-primary)] hover:underline"
                >
                  Open Officer Roster →
                </Link>
              </div>

              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="font-semibold">Departments</div>
                <p className="mt-1 text-xs text-[var(--cl-text-muted)]">
                  Inspect all six municipal departments and SLA staffing.
                </p>
                <Link
                  href="/admin/departments"
                  className="mt-3 inline-block font-semibold text-[var(--cl-primary)] hover:underline"
                >
                  Open Departments →
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </CommandShell>
  );
}
