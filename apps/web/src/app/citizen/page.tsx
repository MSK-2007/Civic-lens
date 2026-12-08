import Link from 'next/link';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@civiclens/design-system';
import { DEPARTMENT_SEED_DATA } from '@civiclens/business-logic';
import { CitizenShell } from '@/components/PortalShells';
import { createRequestSupabaseClient } from '@/lib/api-handler';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function CitizenPortalPage() {
  const session = await requireServerPageAccess({ redirectTo: '/citizen' });
  const supabase = await createRequestSupabaseClient();

  const [totalRes, openRes, resolvedRes] = await Promise.all([
    supabase
      .from('complaints')
      .select('id', { count: 'exact', head: true })
      .eq('reporter_id', session.user.id),
    supabase
      .from('complaints')
      .select('id', { count: 'exact', head: true })
      .eq('reporter_id', session.user.id)
      .neq('status', 'Resolved'),
    supabase
      .from('complaints')
      .select('id', { count: 'exact', head: true })
      .eq('reporter_id', session.user.id)
      .eq('status', 'Resolved'),
  ]);

  const totalCount = totalRes.count ?? 0;
  const openCount = openRes.count ?? 0;
  const resolvedCount = resolvedRes.count ?? 0;

  return (
    <CitizenShell
      title="Citizen Portal"
      subtitle={`Welcome, ${session.user.fullName} (${session.user.role})`}
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Citizen Issue Reporting & Tracking</CardTitle>
                <CardDescription>
                  Verified Supabase session with end-to-end complaint intake, attachment storage,
                  and status tracking.
                </CardDescription>
              </div>
              <Badge variant="success">Authenticated</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-[var(--cl-text-muted)]">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="text-xs uppercase">Total Submitted</div>
                <div className="mt-1 text-2xl font-bold text-[var(--cl-text)]">{totalCount}</div>
              </div>
              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="text-xs uppercase">Active / Open</div>
                <div className="mt-1 text-2xl font-bold text-[var(--cl-text)]">{openCount}</div>
              </div>
              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="text-xs uppercase">Resolved</div>
                <div className="mt-1 text-2xl font-bold text-[var(--cl-text)]">{resolvedCount}</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/citizen/complaints/new"
                className="inline-flex h-10 items-center rounded-md bg-[var(--cl-primary)] px-4 text-sm font-medium text-[var(--cl-primary-fg)]"
              >
                + Report New Civic Issue
              </Link>
              <Link
                href="/citizen/complaints"
                className="inline-flex h-10 items-center rounded-md border border-[var(--cl-border)] px-4 text-sm font-medium text-[var(--cl-text)]"
              >
                View My Complaints
              </Link>
              <Link
                href="/profile"
                className="inline-flex h-10 items-center rounded-md border border-[var(--cl-border)] px-4 text-sm font-medium text-[var(--cl-text)]"
              >
                Manage My Profile
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Supported Civic Departments</CardTitle>
            <CardDescription>
              Issues reported here route to one of six municipal departments.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {DEPARTMENT_SEED_DATA.map((dept) => (
                <div
                  key={dept.id}
                  className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-[var(--cl-text)]">{dept.name}</div>
                    <span className="font-mono text-xs text-[var(--cl-primary)]">
                      {dept.slaTargetHours}h SLA
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[var(--cl-text-muted)]">{dept.description}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </CitizenShell>
  );
}
