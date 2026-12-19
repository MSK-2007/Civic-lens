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
    <Button variant="outline" size="sm" isLoading={signingOut} onClick={() => void handleLogout()}>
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
      title: 'Public',
      items: [{ label: 'CivicLens Home', href: '/', active: pathname === '/' }],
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
    <div className="min-h-screen bg-[#F7F8FC] text-[#20243A] lg:flex">
      <div className="lg:hidden">
        <StaggeredMenu
          position="right"
          colors={['#6C4CF1', '#3985F7']}
          accentColor="#6C4CF1"
          brandTag="C"
          brandTitle="CivicLens"
          menuButtonColor="#6C4CF1"
          openMenuButtonColor="#FFFFFF"
          items={mobileItems}
          displaySocials={false}
          displayItemNumbering={false}
          footerSlot={
            <div className="flex items-center justify-between border-t border-[#E8EAF2] pt-4">
              <Badge variant="purple">Citizen</Badge>
              <SignOutButton />
            </div>
          }
        />
      </div>
      <Sidebar
        className="hidden lg:flex"
        brandTitle="CivicLens"
        brandSubtitle="Citizen Services"
        sections={sections}
        footer={
          <div className="flex items-center justify-between text-xs text-[#73788C]">
            <span>Signed in as Citizen</span>
            <span className="h-2 w-2 rounded-full bg-[#20B486]" />
          </div>
        }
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
          title={title}
          subtitle={subtitle}
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <NotificationsBellButton portalHint="citizen" />
              <Badge variant="purple">Citizen</Badge>
              <SignOutButton />
            </div>
          }
        />
        <main id="main-content" className="flex-1 bg-[#F7F8FC] p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export function CommandShell({
  title,
  subtitle,
  badgeLabel = 'Operations',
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
      title: 'Workspace',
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
          label: 'Security Activity',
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
      title: 'Departments',
      items: DEPARTMENT_SEED_DATA.map((dept) => ({
        label: dept.name,
        href: `/dashboard/${dept.slug}`,
        badge: dept.code,
        active: pathname === `/dashboard/${dept.slug}`,
      })),
    },
    {
      title: 'Public',
      items: [
        { label: 'CivicLens Home', href: '/', active: pathname === '/' },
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
    <div className="min-h-screen bg-[#F7F8FC] text-[#20243A] lg:flex">
      <div className="lg:hidden">
        <StaggeredMenu
          position="right"
          colors={['#6C4CF1', '#3985F7']}
          accentColor="#6C4CF1"
          brandTag="C"
          brandTitle="CivicLens"
          menuButtonColor="#6C4CF1"
          openMenuButtonColor="#FFFFFF"
          items={mobilePrimaryItems}
          socialItems={mobileDeptLinks}
          displaySocials={true}
          displayItemNumbering={false}
          footerSlot={
            <div className="flex items-center justify-between border-t border-[#E8EAF2] pt-4">
              <Badge variant="info">{badgeLabel}</Badge>
              <SignOutButton />
            </div>
          }
        />
      </div>
      <Sidebar
        className="hidden lg:flex"
        brandTitle="CivicLens"
        brandSubtitle="Department & Admin Portal"
        sections={sections}
        footer={
          <div className="flex items-center justify-between text-xs text-[#73788C]">
            <span>Role-based access active</span>
            <span className="h-2 w-2 rounded-full bg-[#20B486]" />
          </div>
        }
        renderLink={(item, className) => (
          <Link
            href={item.href}
            aria-current={item.active ? 'page' : undefined}
            className={className}
          >
            <span className="truncate">{item.label}</span>
            {item.badge ? (
              <span
                className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  item.active ? 'bg-[#6C4CF1] text-white' : 'bg-[#F7F8FC] text-[#73788C]'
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
          title={title}
          subtitle={subtitle}
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <NotificationsBellButton portalHint="command" />
              <Badge variant="info">{badgeLabel}</Badge>
              <SignOutButton />
            </div>
          }
        />
        <main id="main-content" className="flex-1 bg-[#F7F8FC] p-4 sm:p-6 lg:p-8">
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
    sectorCode: 'Roads & Infrastructure',
    mandate:
      'Carriageway resurfacing, pothole remediation, curb integrity, and footpath clearance.',
    fieldFocus: 'Structural pavement and stormwater grating checks prior to monsoon dispatch.',
  },
  waste: {
    sectorCode: 'Solid Waste',
    mandate:
      'Solid waste collection, bulk refuse clearance, bin servicing, and illegal dumping cleanup.',
    fieldFocus: 'Route-level collection audit and hazardous municipal overflow escalation.',
  },
  water: {
    sectorCode: 'Water & Drainage',
    mandate:
      'Potable water distribution mains, supply pressure loss, sewer chokages, and drain repairs.',
    fieldFocus: 'Valve pressure verification, trunk main leak isolation, and drain desilting.',
  },
  electricity: {
    sectorCode: 'Public Lighting & Power',
    mandate: 'Public street lighting circuits, exposed distribution junctions, and pole integrity.',
    fieldFocus: 'Feeder pillar safety lockouts and dark corridor restoration.',
  },
  environment: {
    sectorCode: 'Parks & Environment',
    mandate: 'Municipal parks, tree-fall hazards, urban canopy care, and public open-space upkeep.',
    fieldFocus: 'Storm damage limb clearance and civic green-belt restoration.',
  },
  traffic: {
    sectorCode: 'Traffic & Mobility',
    mandate:
      'Signal timing faults, pedestrian crossing hardware, signage visibility, and corridor safety.',
    fieldFocus: 'Intersection signal controller synchronization and hazard signage.',
  },
};

export function DepartmentDashboardFoundation({ slug }: { slug: DepartmentSlug }) {
  const dept = getDepartmentBySlug(slug);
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
      title={dept.name}
      subtitle={`${profile.sectorCode} • SLA Target: ${dept.slaTargetHours} hours`}
      badgeLabel={dept.code}
    >
      <div className="mx-auto max-w-7xl space-y-6">
        <SectionHeader
          title={`${dept.name} Overview`}
          subtitle={dept.description}
          action={
            <div className="flex flex-wrap gap-1.5">
              {DEPARTMENT_SEED_DATA.map((sibling) => (
                <Link
                  key={sibling.id}
                  href={`/dashboard/${sibling.slug}`}
                  className={`cl-focusable rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    sibling.slug === slug
                      ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                      : 'border-[#E8EAF2] bg-white text-[#20243A] hover:bg-[#EEE9FF] hover:text-[#6C4CF1]'
                  }`}
                >
                  {sibling.code}
                </Link>
              ))}
            </div>
          }
        />

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>Department Queue & SLA Summary</CardTitle>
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
                  Live department metrics computed from active complaint records.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-4">
                    <div className="text-xs font-semibold text-[#73788C]">Total Records</div>
                    <div className="cl-stat mt-1.5 text-[#20243A]">
                      {telemetry.loading ? '--' : (metrics?.total ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E8EAF2] bg-[#EAF2FF]/60 p-4">
                    <div className="text-xs font-semibold text-[#235DC2]">Active Open</div>
                    <div className="cl-stat mt-1.5 text-[#20243A]">
                      {telemetry.loading ? '--' : openCount}
                    </div>
                    <div className="mt-1 text-xs font-medium text-[#73788C]">
                      {unassignedCount} unassigned
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E8EAF2] bg-[#FFF3DF]/80 p-4">
                    <div className="text-xs font-semibold text-[#A66300]">Escalated / Urgent</div>
                    <div className="cl-stat mt-1.5 text-[#20243A]">
                      {telemetry.loading ? '--' : escalatedCount}
                    </div>
                    <div className="mt-1 text-xs font-medium text-[#73788C]">
                      {urgentCount} high priority
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#F5C2C4] bg-[#FEECEC] p-4">
                    <div className="text-xs font-semibold text-[#B4232A]">SLA Breached</div>
                    <div className="cl-stat mt-1.5 text-[#B4232A]">
                      {telemetry.loading ? '--' : breachedCount}
                    </div>
                    <div className="mt-1 text-xs font-medium text-[#B4232A]/80">
                      {atRiskCount} at risk
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8EAF2] bg-white p-4">
                  <div className="mb-3 flex items-center justify-between border-b border-[#E8EAF2] pb-2.5">
                    <span className="text-sm font-bold text-[#20243A]">Status Breakdown</span>
                    <span className="text-xs font-semibold text-[#73788C]">
                      {telemetry.loading ? '--' : `${metrics?.total ?? 0} total`}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {statusCounts.map((row) => {
                      const pct = Math.round((row.value / maxStatusCount) * 100);
                      const isActive =
                        row.label === 'In Progress' ||
                        row.label === 'Reported' ||
                        row.label === 'Reopened';
                      return (
                        <div key={row.label} className="grid grid-cols-12 items-center gap-3">
                          <div className="col-span-4 text-xs font-semibold text-[#20243A] sm:col-span-3">
                            {row.label}
                          </div>
                          <div className="col-span-6 h-3 overflow-hidden rounded-full bg-[#F7F8FC] sm:col-span-7">
                            <div
                              className={`h-full rounded-full ${
                                isActive ? 'bg-[#6C4CF1]' : 'bg-[#20B486]'
                              }`}
                              style={{ width: `${row.value === 0 ? 0 : Math.max(6, pct)}%` }}
                            />
                          </div>
                          <div className="col-span-2 text-right text-xs font-bold text-[#20243A]">
                            {row.value}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8EAF2] bg-white p-4">
                  <div className="mb-3 flex items-center justify-between border-b border-[#E8EAF2] pb-2.5">
                    <span className="text-sm font-bold text-[#20243A]">Officer Workloads</span>
                    <span className="text-xs font-semibold text-[#73788C]">
                      {telemetry.workloads.length} active officers
                    </span>
                  </div>
                  {telemetry.loading ? (
                    <p className="text-xs font-medium text-[#73788C]">
                      Loading officer workloads...
                    </p>
                  ) : telemetry.workloads.length === 0 ? (
                    <p className="rounded-xl bg-[#F7F8FC] p-3 text-xs text-[#73788C]">
                      No department officers are currently assigned to {dept.name}.
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {telemetry.workloads.map((w) => (
                        <div
                          key={w.userId}
                          className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#20243A]">{w.fullName}</span>
                            {w.isPrimary ? <Badge variant="purple">Primary</Badge> : null}
                          </div>
                          <div className="mt-2.5 grid grid-cols-3 gap-2 text-[11px] font-semibold">
                            <div className="rounded-lg bg-white px-2 py-1.5 text-[#20243A]">
                              Active: {w.activeCount}
                            </div>
                            <div
                              className={`rounded-lg px-2 py-1.5 ${
                                w.overdueCount > 0
                                  ? 'bg-[#FEECEC] text-[#B4232A]'
                                  : 'bg-white text-[#20243A]'
                              }`}
                            >
                              Overdue: {w.overdueCount}
                            </div>
                            <div className="rounded-lg bg-white px-2 py-1.5 text-[#147A59]">
                              Done: {w.resolved30dCount}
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
            <Card>
              <CardHeader>
                <CardTitle>Department Charter & SLA</CardTitle>
                <CardDescription>{profile.sectorCode}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-4">
                  <div className="text-xs font-semibold text-[#73788C]">Scope of Work</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#20243A]">{profile.mandate}</p>
                </div>
                <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-4">
                  <div className="text-xs font-semibold text-[#73788C]">Field Focus</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#20243A]">
                    {profile.fieldFocus}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-gradient-to-br from-[#6C4CF1] to-[#3985F7] p-3.5 text-white">
                    <div className="text-[11px] font-semibold text-white/80">SLA Target</div>
                    <div className="mt-1 text-2xl font-bold">{dept.slaTargetHours}h</div>
                  </div>
                  <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3.5">
                    <div className="text-[11px] font-semibold text-[#73788C]">SLA Compliance</div>
                    <div className="mt-1 text-xs font-bold text-[#20243A]">
                      {telemetry.loading
                        ? '--'
                        : `${metrics?.resolvedWithinSla ?? 0} on time / ${metrics?.resolvedAfterSla ?? 0} late`}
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
          description="Live assigned and unassigned civic complaints for this department."
        />
      </div>
    </CommandShell>
  );
}
