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
    <CitizenShell title="Citizen Portal" subtitle={`Welcome back, ${session.user.fullName}`}>
      <div className="mx-auto max-w-6xl space-y-8">
        <SectionHeader
          title="Your Civic Reports"
          subtitle="Track your submitted issues, upload evidence, and follow municipal updates."
          action={<Badge variant="success">Verified Account</Badge>}
        />

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <Card>
              <CardHeader>
                <CardTitle>Complaint Summary</CardTitle>
                <CardDescription>
                  Live summary of complaints submitted from your account.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-4">
                    <div className="text-xs font-semibold text-[#73788C]">Total Submitted</div>
                    <div className="cl-stat mt-1.5 text-[#20243A]">{totalCount}</div>
                  </div>
                  <div className="rounded-xl border border-[#D9cffc] bg-[#EEE9FF] p-4">
                    <div className="text-xs font-semibold text-[#6C4CF1]">Active / Open</div>
                    <div className="cl-stat mt-1.5 text-[#6C4CF1]">{openCount}</div>
                  </div>
                  <div className="rounded-xl border border-[#BFEBD9] bg-[#E6F8F1] p-4">
                    <div className="text-xs font-semibold text-[#147A59]">Resolved</div>
                    <div className="cl-stat mt-1.5 text-[#147A59]">{resolvedCount}</div>
                  </div>
                </div>

                <div className="flex flex-col gap-3 border-t border-[#E8EAF2] pt-5 sm:flex-row sm:flex-wrap">
                  <Link
                    href="/citizen/complaints/new"
                    className="cl-focusable inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#6C4CF1] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#5B3CE0]"
                  >
                    <span>Report New Issue</span>
                    <span aria-hidden="true">+</span>
                  </Link>
                  <Link
                    href="/citizen/complaints"
                    className="cl-focusable inline-flex min-h-11 items-center justify-center rounded-xl border border-[#E8EAF2] bg-white px-5 py-2.5 text-sm font-semibold text-[#20243A] transition-colors hover:bg-[#F7F8FC]"
                  >
                    View My Complaints →
                  </Link>
                  <Link
                    href="/profile"
                    className="cl-focusable inline-flex min-h-11 items-center justify-center rounded-xl bg-[#F7F8FC] px-5 py-2.5 text-sm font-semibold text-[#20243A] transition-colors hover:bg-[#EEE9FF] hover:text-[#6C4CF1]"
                  >
                    Manage Profile
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-4">
            <Card className="h-full">
              <CardHeader>
                <CardTitle>How Reporting Works</CardTitle>
                <CardDescription>Simple, transparent tracking</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs leading-relaxed">
                <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3.5">
                  <div className="font-semibold text-[#6C4CF1]">1. Unique Reference Number</div>
                  <p className="mt-1 text-[#73788C]">
                    Every report receives a unique reference code and a target department SLA
                    deadline.
                  </p>
                </div>
                <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3.5">
                  <div className="font-semibold text-[#6C4CF1]">2. Private Evidence Storage</div>
                  <p className="mt-1 text-[#73788C]">
                    Photos and PDFs are stored privately and shared only with you and authorized
                    department staff.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <section className="space-y-4">
          <SectionHeader
            title="Supported City Departments"
            subtitle="Complaints are routed directly to the responsible municipal department."
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DEPARTMENT_SEED_DATA.map((dept) => (
              <div
                key={dept.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E8EAF2] bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#EEE9FF] px-2.5 py-0.5 text-xs font-semibold text-[#6C4CF1]">
                      {dept.code}
                    </span>
                    <span className="rounded-full bg-[#F7F8FC] px-2.5 py-0.5 text-xs font-semibold text-[#73788C]">
                      {dept.slaTargetHours}h SLA
                    </span>
                  </div>
                  <div className="mt-3 text-base font-bold text-[#20243A]">{dept.name}</div>
                  <p className="mt-1 text-xs leading-relaxed text-[#73788C]">{dept.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </CitizenShell>
  );
}
