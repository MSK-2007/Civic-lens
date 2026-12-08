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
    <CitizenShell
      title="Citizen Portal"
      subtitle={`${session.user.fullName} • ROLE: ${session.user.role}`}
    >
      <div className="mx-auto max-w-6xl space-y-8">
        <SectionHeader
          number="01"
          title="Issue Reporting & Case Summary"
          subtitle="Verified Supabase citizen session backed by private evidence storage and audit timelines."
          action={<Badge variant="success">Authenticated</Badge>}
        />

        {/* Asymmetric 8 / 4 Citizen Overview */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <Card pattern="grid">
              <CardHeader>
                <CardTitle>Submitted Grievance Telemetry</CardTitle>
                <CardDescription>
                  Live database counts scoped exclusively to your verified reporter account.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4">
                    <div className="swiss-label text-[#000000]/75">Total Submitted</div>
                    <div className="swiss-stat mt-2 text-[#000000]">{totalCount}</div>
                  </div>
                  <div className="border-2 border-[#000000] bg-[#FF3000] p-4">
                    <div className="swiss-label text-[#000000]">Active / Open</div>
                    <div className="swiss-stat mt-2 text-[#000000]">{openCount}</div>
                  </div>
                  <div className="border-2 border-[#000000] bg-[#000000] p-4 text-[#FFFFFF]">
                    <div className="font-mono text-xs font-bold tracking-[0.14em] text-[#FFFFFF]/80 uppercase">
                      Resolved
                    </div>
                    <div className="swiss-stat mt-2 text-[#FFFFFF]">{resolvedCount}</div>
                  </div>
                </div>

                <div className="flex flex-col gap-3 border-t-2 border-[#000000] pt-5 sm:flex-row sm:flex-wrap">
                  <Link
                    href="/citizen/complaints/new"
                    className="group cl-focusable cl-mechanical inline-flex min-h-11 items-center justify-between gap-3 border-2 border-[#000000] bg-[#000000] px-5 py-2.5 text-xs font-black tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
                  >
                    <span>Report New Civic Issue</span>
                    <span aria-hidden="true" className="cl-rotate-plus font-mono text-base">
                      +
                    </span>
                  </Link>
                  <Link
                    href="/citizen/complaints"
                    className="cl-focusable cl-mechanical inline-flex min-h-11 items-center justify-center border-2 border-[#000000] bg-[#FFFFFF] px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
                  >
                    View My Complaints →
                  </Link>
                  <Link
                    href="/profile"
                    className="cl-focusable cl-mechanical inline-flex min-h-11 items-center justify-center border-2 border-[#000000] bg-[#F2F2F2] px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#FF3000]"
                  >
                    Manage My Profile
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-4">
            <Card pattern="diagonal" muted className="h-full">
              <CardHeader>
                <CardTitle>02 // Intake Protocol</CardTitle>
                <CardDescription>Submission guarantees & SLA rules</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 bg-[#FFFFFF] text-xs font-medium leading-relaxed">
                <div className="border-2 border-[#000000] bg-[#F2F2F2] p-3">
                  <div className="font-mono text-[10px] font-black tracking-[0.14em] uppercase">
                    STEP 01 — REFERENCE ID
                  </div>
                  <p className="mt-1">
                    Each submission generates a deterministic reference code and assigns a target
                    department SLA deadline.
                  </p>
                </div>
                <div className="border-2 border-[#000000] bg-[#F2F2F2] p-3">
                  <div className="font-mono text-[10px] font-black tracking-[0.14em] uppercase">
                    STEP 02 — EVIDENCE STORAGE
                  </div>
                  <p className="mt-1">
                    Photos and PDFs are stored privately with signed access scoped strictly to you
                    and authorized department staff.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Supported Departments */}
        <section className="space-y-4">
          <SectionHeader
            number="02"
            title="Municipal Department Routing"
            subtitle="Complaints submitted here route directly to one of six municipal jurisdictions."
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DEPARTMENT_SEED_DATA.map((dept, index) => (
              <div
                key={dept.id}
                className="flex flex-col justify-between border-2 border-[#000000] bg-[#FFFFFF] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 border-b-2 border-[#000000] pb-2">
                    <span className="font-mono text-xs font-black uppercase">
                      {`${String(index + 1).padStart(2, '0')} // ${dept.code}`}
                    </span>
                    <span className="border border-[#000000] bg-[#FF3000] px-2 py-0.5 font-mono text-[11px] font-black text-[#000000]">
                      {dept.slaTargetHours}H SLA
                    </span>
                  </div>
                  <div className="mt-2.5 text-sm font-black tracking-tight uppercase">
                    {dept.name}
                  </div>
                  <p className="mt-1 text-xs font-normal text-[#000000]/80">{dept.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </CitizenShell>
  );
}
