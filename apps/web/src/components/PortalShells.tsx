'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Header,
  SectionHeader,
  Sidebar,
  type SidebarSection,
} from '@civiclens/design-system';
import { DEPARTMENT_SEED_DATA, getDepartmentBySlug } from '@civiclens/business-logic';
import { createApiClient } from '@civiclens/api-client';
import { createBrowserSupabaseClient } from '@civiclens/shared/supabase-browser';
import {
  COMPLAINT_STATUSES,
  type CommandOperationalMetrics,
  type DepartmentSlug,
  type OfficerWorkloadSummary,
} from '@civiclens/types';
import { NotificationsBellButton } from './NotificationsCenter';
import { ComplaintDirectoryView } from './ComplaintWorkflowViews';
import { StaggeredMenu, type StaggeredMenuItem } from './StaggeredMenu';

function SignOutButton() {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      const apiClient = createApiClient({ baseUrl: window.location.origin });
      await apiClient.logoutServerSession().catch(() => undefined);
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut().catch(() => undefined);
    } finally {
      setSigningOut(false);
      router.push('/login');
      router.refresh();
    }
  };

  return (
    <Button variant="danger" size="sm" isLoading={signingOut} onClick={() => void handleLogout()}>
      Sign Out
    </Button>
  );
}

export function CitizenShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const sections: SidebarSection[] = [
    {
      title: 'Citizen Portal',
      items: [
        { label: 'Citizen Home', href: '/citizen', active: pathname === '/citizen' },
        {
          label: 'Report Issue',
          href: '/citizen/complaints/new',
          active: pathname === '/citizen/complaints/new',
        },
        {
          label: 'My Complaints',
          href: '/citizen/complaints',
          active:
            pathname.startsWith('/citizen/complaints') && pathname !== '/citizen/complaints/new',
        },
        { label: 'My Profile', href: '/profile', active: pathname === '/profile' },
        { label: 'Settings', href: '/settings', active: pathname === '/settings' },
      ],
    },
    {
      title: 'System Index',
      items: [{ label: 'Portal Directory', href: '/', active: pathname === '/' }],
    },
  ];

  const mobileItems: StaggeredMenuItem[] = sections.flatMap((sec) =>
    sec.items.map((item) => ({
      label: item.label,
      link: item.href,
      active: item.active,
    })),
  );

  return (
    <div data-theme="light" className="min-h-screen bg-[#FFFFFF] text-[#000000] lg:flex">
      <div className="lg:hidden">
        <StaggeredMenu
          position="right"
          colors={['#000000', '#FF3000']}
          accentColor="#FF3000"
          brandTag="CL // CITIZEN"
          brandTitle="Citizen Portal"
          menuButtonColor="#FFFFFF"
          openMenuButtonColor="#000000"
          items={mobileItems}
          displaySocials={false}
          displayItemNumbering={true}
          footerSlot={
            <div className="flex items-center justify-between border-t-2 border-[#000000] pt-4">
              <Badge variant="info">Citizen</Badge>
              <SignOutButton />
            </div>
          }
        />
      </div>
      <Sidebar
        className="hidden lg:flex"
        brandTitle="CivicLens"
        brandSubtitle="Citizen Services Portal"
        sections={sections}
        footer="01 // AUTHENTICATED CITIZEN SESSION"
        renderLink={(item, className) => (
          <Link
            href={item.href}
            aria-current={item.active ? 'page' : undefined}
            className={className}
          >
            <span className="truncate">{item.label}</span>
          </Link>
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          numberTag="PORTAL // CITIZEN"
          title={title}
          subtitle={subtitle}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <NotificationsBellButton portalHint="citizen" />
              <Badge variant="info">Citizen</Badge>
              <SignOutButton />
            </div>
          }
        />
        <main id="main-content" className="swiss-noise flex-1 bg-[#FFFFFF] p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export function CommandShell({
  title,
  subtitle,
  badgeLabel = 'Command Center',
  children,
}: {
  title: string;
  subtitle?: string;
  badgeLabel?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const sections: SidebarSection[] = [
    {
      title: 'Command & Admin',
      items: [
        { label: 'Central Command', href: '/dashboard', active: pathname === '/dashboard' },
        {
          label: 'All Complaints',
          href: '/admin/complaints',
          active: pathname.startsWith('/admin/complaints'),
        },
        { label: 'Admin Overview', href: '/admin', active: pathname === '/admin' },
        {
          label: 'User Management',
          href: '/admin/users',
          active: pathname.startsWith('/admin/users'),
        },
        {
          label: 'Officer Assignments',
          href: '/admin/officers',
          active: pathname === '/admin/officers',
        },
        {
          label: 'Departments',
          href: '/admin/departments',
          active: pathname === '/admin/departments',
        },
        {
          label: 'Audit Logs',
          href: '/admin/audit-logs',
          active: pathname === '/admin/audit-logs',
        },
        {
          label: 'AI Intelligence',
          href: '/admin/ai',
          active: pathname.startsWith('/admin/ai'),
        },
        { label: 'My Profile', href: '/profile', active: pathname === '/profile' },
        { label: 'Settings', href: '/settings', active: pathname === '/settings' },
      ],
    },
    {
      title: 'Six Departments',
      items: DEPARTMENT_SEED_DATA.map((dept) => ({
        label: dept.name,
        href: `/dashboard/${dept.slug}`,
        badge: dept.code,
        active: pathname === `/dashboard/${dept.slug}`,
      })),
    },
    {
      title: 'Public Index',
      items: [
        { label: 'Portal Directory', href: '/', active: pathname === '/' },
        { label: 'Citizen Portal', href: '/citizen', active: pathname === '/citizen' },
      ],
    },
  ];

  const mobilePrimaryItems: StaggeredMenuItem[] = (sections[0]?.items ?? []).map((item) => ({
    label: item.label,
    link: item.href,
    active: item.active,
  }));
  const mobileDeptLinks = DEPARTMENT_SEED_DATA.map((dept) => ({
    label: dept.code,
    link: `/dashboard/${dept.slug}`,
  }));

  return (
    <div data-theme="light" className="min-h-screen bg-[#FFFFFF] text-[#000000] lg:flex">
      <div className="lg:hidden">
        <StaggeredMenu
          position="right"
          colors={['#000000', '#FF3000']}
          accentColor="#FF3000"
          brandTag="CL // COMMAND"
          brandTitle="CivicLens Ops"
          menuButtonColor="#FFFFFF"
          openMenuButtonColor="#000000"
          items={mobilePrimaryItems}
          socialItems={mobileDeptLinks}
          displaySocials={true}
          displayItemNumbering={true}
          footerSlot={
            <div className="flex items-center justify-between border-t-2 border-[#000000] pt-4">
              <Badge variant="warning">{badgeLabel}</Badge>
              <SignOutButton />
            </div>
          }
        />
      </div>
      <Sidebar
        className="hidden lg:flex"
        brandTitle="CivicLens Command"
        brandSubtitle="Municipal Operations & SLA Control"
        sections={sections}
        footer="02 // SERVER-ENFORCED RBAC ACTIVE"
        renderLink={(item, className) => (
          <Link
            href={item.href}
            aria-current={item.active ? 'page' : undefined}
            className={className}
          >
            <span className="truncate">{item.label}</span>
            {item.badge ? (
              <span
                className={`ml-2 shrink-0 border px-1.5 py-0.5 font-mono text-[10px] font-black uppercase ${
                  item.active
                    ? 'border-[#FF3000] bg-[#FF3000] text-[#000000]'
                    : 'border-[#000000] bg-[#F2F2F2] text-[#000000]'
                }`}
              >
                {item.badge}
              </span>
            ) : null}
          </Link>
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          numberTag="COMMAND // OPS"
          title={title}
          subtitle={subtitle}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <NotificationsBellButton portalHint="command" />
              <Badge variant="warning">{badgeLabel}</Badge>
              <SignOutButton />
            </div>
          }
        />
        <main id="main-content" className="swiss-noise flex-1 bg-[#FFFFFF] p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

const DEPARTMENT_OPERATIONAL_PROFILES: Record<
  DepartmentSlug,
  { sectorCode: string; mandate: string; fieldFocus: string }
> = {
  roads: {
    sectorCode: 'UNIT-01',
    mandate:
      'Carriageway resurfacing, pothole remediation, curb integrity, and footpath clearance.',
    fieldFocus: 'Structural pavement & stormwater grating checks prior to monsoon dispatch.',
  },
  waste: {
    sectorCode: 'UNIT-02',
    mandate:
      'Solid waste collection, bulk refuse clearance, bin servicing, and illegal dumping cleanup.',
    fieldFocus: 'Route-level collection audit and hazardous municipal overflow escalation.',
  },
  water: {
    sectorCode: 'UNIT-03',
    mandate:
      'Potable water distribution mains, supply pressure loss, sewer chokages, and drain repairs.',
    fieldFocus: 'Valve pressure verification, trunk main leak isolation, and drain desilting.',
  },
  electricity: {
    sectorCode: 'UNIT-04',
    mandate: 'Public street lighting circuits, exposed distribution junctions, and pole integrity.',
    fieldFocus: 'Feeder pillar safety lockouts and dark corridor restoration.',
  },
  environment: {
    sectorCode: 'UNIT-05',
    mandate: 'Municipal parks, tree-fall hazards, urban canopy care, and public open-space upkeep.',
    fieldFocus: 'Storm damage limb clearance and civic green-belt restoration.',
  },
  traffic: {
    sectorCode: 'UNIT-06',
    mandate:
      'Signal timing faults, pedestrian crossing hardware, signage visibility, and corridor safety.',
    fieldFocus: 'Intersection signal controller synchronization and hazard signage.',
  },
};

export function DepartmentDashboardFoundation({ slug }: { slug: DepartmentSlug }) {
  const dept = getDepartmentBySlug(slug);
  const deptIndex = DEPARTMENT_SEED_DATA.findIndex((item) => item.slug === slug) + 1;
  const [telemetry, setTelemetry] = useState<{
    loading: boolean;
    metrics: CommandOperationalMetrics | null;
    workloads: OfficerWorkloadSummary[];
  }>({ loading: true, metrics: null, workloads: [] });

  useEffect(() => {
    if (!dept) return;
    const targetDeptId = dept.id;
    let active = true;
    async function loadTelemetry() {
      try {
        const client = createApiClient({ baseUrl: window.location.origin });
        const [metrics, workloadRes] = await Promise.all([
          client.getOperationalMetrics({ departmentId: targetDeptId }),
          client.getOfficerWorkloads({ departmentId: targetDeptId }),
        ]);
        if (active) {
          setTelemetry({
            loading: false,
            metrics,
            workloads: workloadRes.workloads,
          });
        }
      } catch {
        if (active) {
          setTelemetry({ loading: false, metrics: null, workloads: [] });
        }
      }
    }
    void loadTelemetry();
    return () => {
      active = false;
    };
  }, [dept]);

  if (!dept) {
    return null;
  }

  const profile = DEPARTMENT_OPERATIONAL_PROFILES[slug];
  const metrics = telemetry.metrics;
  const openCount = metrics?.open ?? 0;
  const unassignedCount = metrics?.unassigned ?? 0;
  const breachedCount = metrics?.breached ?? 0;
  const atRiskCount = metrics?.atRisk ?? 0;
  const escalatedCount = metrics?.escalated ?? 0;
  const urgentCount = (metrics?.byPriority.Critical ?? 0) + (metrics?.byPriority.High ?? 0);

  const statusCounts = COMPLAINT_STATUSES.map((status) => ({
    label: status,
    value: metrics?.byStatus[status] ?? 0,
  }));
  const maxStatusCount = Math.max(1, ...statusCounts.map((s) => s.value));

  return (
    <CommandShell
      title={`${dept.name}`}
      subtitle={`${profile.sectorCode} • CODE: ${dept.code} • SLA TARGET: ${dept.slaTargetHours}H`}
      badgeLabel={dept.code}
    >
      <div className="mx-auto max-w-7xl space-y-8">
        <SectionHeader
          number={String(deptIndex).padStart(2, '0')}
          title={`${dept.name} Operations`}
          subtitle={dept.description}
          action={
            <div className="flex flex-wrap gap-2">
              {DEPARTMENT_SEED_DATA.map((sibling) => (
                <Link
                  key={sibling.id}
                  href={`/dashboard/${sibling.slug}`}
                  className={`cl-focusable cl-mechanical border-2 border-[#000000] px-2.5 py-1.5 font-mono text-[11px] font-black uppercase ${
                    sibling.slug === slug
                      ? 'bg-[#FF3000] text-[#000000]'
                      : 'bg-[#FFFFFF] text-[#000000] hover:bg-[#000000] hover:text-[#FFFFFF]'
                  }`}
                >
                  {sibling.code}
                </Link>
              ))}
            </div>
          }
        />

        {/* Asymmetric 8 / 4 Swiss Operational Split */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <Card pattern="grid">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>01 // Exact Department Queue & SLA Telemetry</CardTitle>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant={breachedCount > 0 ? 'urgent' : 'success'}>
                      {breachedCount > 0 ? `${breachedCount} SLA Breached` : 'No SLA Breaches'}
                    </Badge>
                    {atRiskCount > 0 ? (
                      <Badge variant="warning">{atRiskCount} At Risk</Badge>
                    ) : null}
                  </div>
                </div>
                <CardDescription>
                  Aggregated directly in PostgreSQL across all records via{' '}
                  <code className="font-mono text-xs">/api/v1/operations/metrics</code>.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4">
                    <div className="swiss-label text-[#000000]/75">Total Records</div>
                    <div className="swiss-stat mt-2 text-[#000000]">
                      {telemetry.loading ? '--' : (metrics?.total ?? 0)}
                    </div>
                  </div>
                  <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4">
                    <div className="swiss-label text-[#000000]/75">Active Open</div>
                    <div className="swiss-stat mt-2 text-[#000000]">
                      {telemetry.loading ? '--' : openCount}
                    </div>
                    <div className="mt-1 font-mono text-[11px] font-bold text-[#000000]/75 uppercase">
                      {unassignedCount} UNASSIGNED
                    </div>
                  </div>
                  <div className="border-2 border-[#000000] bg-[#F2F2F2] p-4">
                    <div className="swiss-label text-[#000000]">Escalated / Urgent</div>
                    <div className="swiss-stat mt-2 text-[#000000]">
                      {telemetry.loading ? '--' : escalatedCount}
                    </div>
                    <div className="mt-1 font-mono text-[11px] font-bold text-[#000000]/75 uppercase">
                      {urgentCount} CRIT/HIGH
                    </div>
                  </div>
                  <div className="border-2 border-[#000000] bg-[#FF3000] p-4">
                    <div className="swiss-label text-[#000000]">SLA Breached</div>
                    <div className="swiss-stat mt-2 text-[#000000]">
                      {telemetry.loading ? '--' : breachedCount}
                    </div>
                    <div className="mt-1 font-mono text-[11px] font-black text-[#000000] uppercase">
                      {atRiskCount} AT RISK
                    </div>
                  </div>
                </div>

                {/* Live workflow distribution matrix */}
                <div className="mt-6 border-2 border-[#000000] bg-[#FFFFFF] p-4">
                  <div className="mb-3 flex items-center justify-between border-b-2 border-[#000000] pb-2">
                    <span className="text-xs font-black tracking-[0.14em] uppercase">
                      Workflow State Distribution ({dept.code})
                    </span>
                    <span className="font-mono text-xs font-bold uppercase">
                      {telemetry.loading ? '--' : `${metrics?.total ?? 0} TOTAL`}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {statusCounts.map((row) => {
                      const pct = Math.round((row.value / maxStatusCount) * 100);
                      return (
                        <div key={row.label} className="grid grid-cols-12 items-center gap-3">
                          <div className="col-span-4 text-xs font-bold tracking-[0.08em] uppercase sm:col-span-3">
                            {row.label}
                          </div>
                          <div className="col-span-6 h-4 border-2 border-[#000000] bg-[#F2F2F2] sm:col-span-7">
                            <div
                              className={`h-full ${
                                row.label === 'In Progress' ||
                                row.label === 'Reported' ||
                                row.label === 'Reopened'
                                  ? 'bg-[#FF3000]'
                                  : 'bg-[#000000]'
                              }`}
                              style={{ width: `${row.value === 0 ? 0 : Math.max(6, pct)}%` }}
                            />
                          </div>
                          <div className="col-span-2 text-right font-mono text-xs font-black">
                            {row.value}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live Officer Workload Matrix */}
                <div className="mt-6 border-2 border-[#000000] bg-[#FFFFFF] p-4">
                  <div className="mb-3 flex items-center justify-between border-b-2 border-[#000000] pb-2">
                    <span className="text-xs font-black tracking-[0.14em] uppercase">
                      02 // Assigned Officer Workloads ({dept.code})
                    </span>
                    <span className="font-mono text-xs font-bold uppercase">
                      {telemetry.workloads.length} ACTIVE OFFICERS
                    </span>
                  </div>
                  {telemetry.loading ? (
                    <p className="font-mono text-xs font-bold uppercase">Loading officer load...</p>
                  ) : telemetry.workloads.length === 0 ? (
                    <p className="bg-[#F2F2F2] p-3 text-xs font-medium text-[#000000]">
                      No department officers are currently assigned to {dept.name}.
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {telemetry.workloads.map((w) => (
                        <div
                          key={w.userId}
                          className="border-2 border-[#000000] bg-[#F2F2F2] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black uppercase">{w.fullName}</span>
                            {w.isPrimary ? <Badge variant="info">Primary</Badge> : null}
                          </div>
                          <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11px] font-bold uppercase">
                            <div className="border border-[#000000] bg-[#FFFFFF] p-1.5">
                              ACTIVE: {w.activeCount}
                            </div>
                            <div
                              className={`border border-[#000000] p-1.5 ${
                                w.overdueCount > 0 ? 'bg-[#FF3000]' : 'bg-[#FFFFFF]'
                              }`}
                            >
                              OVERDUE: {w.overdueCount}
                            </div>
                            <div className="border border-[#000000] bg-[#FFFFFF] p-1.5">
                              30D DONE: {w.resolved30dCount}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-4">
            <Card pattern="diagonal" muted>
              <CardHeader>
                <CardTitle>03 // Jurisdiction Charter & SLA</CardTitle>
                <CardDescription>{profile.sectorCode} Specification</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="border-2 border-[#000000] bg-[#FFFFFF] p-3.5">
                  <div className="swiss-label text-[#000000]/75">Operational Mandate</div>
                  <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#000000]">
                    {profile.mandate}
                  </p>
                </div>
                <div className="border-2 border-[#000000] bg-[#FFFFFF] p-3.5">
                  <div className="swiss-label text-[#000000]/75">Field Dispatch Focus</div>
                  <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#000000]">
                    {profile.fieldFocus}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border-2 border-[#000000] bg-[#000000] p-3 text-[#FFFFFF]">
                    <div className="font-mono text-[10px] tracking-[0.16em] text-[#FF3000] uppercase">
                      SLA Target
                    </div>
                    <div className="mt-1 text-xl font-black">{dept.slaTargetHours}H</div>
                  </div>
                  <div className="border-2 border-[#000000] bg-[#FFFFFF] p-3">
                    <div className="font-mono text-[10px] tracking-[0.16em] text-[#000000]/75 uppercase">
                      Resolved SLA Rate
                    </div>
                    <div className="mt-1 font-mono text-xs font-black uppercase">
                      {telemetry.loading
                        ? '--'
                        : `${metrics?.resolvedWithinSla ?? 0} IN / ${metrics?.resolvedAfterSla ?? 0} LATE`}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <ComplaintDirectoryView
          mode="officer"
          fixedDepartmentId={dept.id}
          detailBasePath="/dashboard/complaints"
          title={`${dept.name} Complaint Queue`}
          description="Live assigned and unassigned civic complaints scoped to this department."
        />
      </div>
    </CommandShell>
  );
}
