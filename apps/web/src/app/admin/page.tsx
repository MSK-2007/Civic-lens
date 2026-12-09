import Link from 'next/link';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SectionHeader,
} from '@civiclens/design-system';
import { CommandShell } from '@/components/PortalShells';
import type { CommandOperationalMetrics } from '@civiclens/types';
import { createRequestSupabaseClient } from '@/lib/api-handler';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function AdminPortalPage() {
  const session = await requireServerPageAccess({
    allowedRoles: ['administrator'],
    redirectTo: '/admin',
  });

  const supabase = await createRequestSupabaseClient();
  const metricsRes = await Promise.resolve(
    supabase.rpc('get_command_operational_metrics', { p_department_id: null }),
  ).catch(() => ({ data: null }));

  const metrics = (metricsRes.data ?? null) as CommandOperationalMetrics | null;
  const totalComplaints = metrics?.total ?? 0;
  const unassignedCount = metrics?.unassigned ?? 0;
  const overdueCount = metrics?.breached ?? 0;
  const escalatedCount = metrics?.escalated ?? 0;

  const adminModules = [
    {
      index: '01',
      title: 'All Complaints',
      description: 'Monitor SLAs, reassign stalled tickets, and intervene across all departments.',
      href: '/admin/complaints',
      cta: 'Open Complaints Oversight →',
      highlight: true,
    },
    {
      index: '02',
      title: 'User Management',
      description: 'Search accounts, assign roles, and activate or suspend user access.',
      href: '/admin/users',
      cta: 'Open Users Directory →',
      highlight: false,
    },
    {
      index: '03',
      title: 'Officer Assignments',
      description: 'Manage active department officers and department membership rules.',
      href: '/admin/officers',
      cta: 'Open Officer Roster →',
      highlight: false,
    },
    {
      index: '04',
      title: 'Departments',
      description: 'Inspect all six municipal departments, SLAs, and officer staffing.',
      href: '/admin/departments',
      cta: 'Open Departments →',
      highlight: false,
    },
    {
      index: '05',
      title: 'Audit Logs',
      description: 'Inspect append-only escalation, batch assignment, role, and access audit logs.',
      href: '/admin/audit-logs',
      cta: 'Open Audit Trail →',
      highlight: false,
    },
    {
      index: '06',
      title: 'AI Intelligence',
      description:
        'Monitor Gemini classification, 768-dim pgvector coverage, duplicate reviews, and AI failures.',
      href: '/admin/ai',
      cta: 'Open AI Governance →',
      highlight: true,
    },
  ];

  return (
    <CommandShell
      title="Administrator Portal"
      subtitle={`${session.user.fullName} (${session.user.email})`}
      badgeLabel="Administrator"
    >
      <div className="mx-auto max-w-6xl space-y-8">
        <SectionHeader
          number="01"
          title="Governance, Oversight & SLA Control"
          subtitle="Server-verified administrator session backed by PostgreSQL RLS and append-only audit logging."
          action={<Badge variant="urgent">Administrator</Badge>}
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border-4 border-[#000000] bg-[#FFFFFF] p-5">
            <div className="swiss-label text-[#000000]/75">Total Complaints</div>
            <div className="swiss-stat mt-2 text-[#000000]">{totalComplaints}</div>
          </div>
          <div className="border-4 border-[#000000] bg-[#F2F2F2] p-5">
            <div className="swiss-label text-[#000000]">Open Unassigned</div>
            <div className="swiss-stat mt-2 text-[#000000]">{unassignedCount}</div>
          </div>
          <div className="border-4 border-[#000000] bg-[#FFFFFF] p-5">
            <div className="swiss-label text-[#000000]/75">Active Escalated</div>
            <div className="swiss-stat mt-2 text-[#000000]">{escalatedCount}</div>
          </div>
          <div className="border-4 border-[#000000] bg-[#FF3000] p-5">
            <div className="swiss-label text-[#000000]">SLA Breached</div>
            <div className="swiss-stat mt-2 text-[#000000]">{overdueCount}</div>
          </div>
        </div>

        <Card pattern="dots" muted>
          <CardHeader>
            <CardTitle>02 // Administrative Modules</CardTitle>
            <CardDescription>
              Direct governance consoles protected by strict administrator RBAC verification.
            </CardDescription>
          </CardHeader>
          <CardContent className="bg-[#FFFFFF]">
            <div className="grid gap-4 sm:grid-cols-2">
              {adminModules.map((mod) => (
                <div
                  key={mod.href}
                  className="flex flex-col justify-between border-2 border-[#000000] bg-[#FFFFFF] p-5"
                >
                  <div>
                    <div className="flex items-center justify-between border-b-2 border-[#000000] pb-2">
                      <span className="font-mono text-xs font-black uppercase">
                        MOD // {mod.index}
                      </span>
                      {mod.highlight ? (
                        <span className="border border-[#000000] bg-[#FF3000] px-1.5 py-0.5 font-mono text-[10px] font-black uppercase">
                          PRIORITY
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-3 text-base font-black tracking-tight uppercase">
                      {mod.title}
                    </div>
                    <p className="mt-1.5 text-xs font-normal leading-relaxed text-[#000000]/80">
                      {mod.description}
                    </p>
                  </div>
                  <Link
                    href={mod.href}
                    className={`cl-focusable cl-mechanical mt-4 inline-flex min-h-11 items-center justify-between border-2 border-[#000000] px-4 py-2 text-xs font-bold tracking-[0.12em] uppercase ${
                      mod.highlight
                        ? 'bg-[#000000] text-[#FFFFFF] hover:bg-[#FF3000] hover:text-[#000000]'
                        : 'bg-[#F2F2F2] text-[#000000] hover:bg-[#000000] hover:text-[#FFFFFF]'
                    }`}
                  >
                    <span>{mod.cta}</span>
                  </Link>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </CommandShell>
  );
}
