'use client';

import { useState } from 'react';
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
  Sidebar,
  type SidebarSection,
} from '@civiclens/design-system';
import { DEPARTMENT_SEED_DATA, getDepartmentBySlug } from '@civiclens/business-logic';
import { createApiClient } from '@civiclens/api-client';
import { createBrowserSupabaseClient } from '@civiclens/shared/supabase-browser';
import type { DepartmentSlug } from '@civiclens/types';
import { NotificationsBellButton } from './NotificationsCenter';
import { ComplaintDirectoryView } from './ComplaintWorkflowViews';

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
      title: 'Navigation',
      items: [{ label: 'Portal Directory', href: '/', active: pathname === '/' }],
    },
  ];

  return (
    <div
      data-theme="light"
      className="min-h-screen bg-[var(--cl-bg)] text-[var(--cl-text)] lg:flex"
    >
      <Sidebar
        brandTitle="CivicLens"
        brandSubtitle="Citizen Services Portal"
        sections={sections}
        footer="Authenticated Citizen Session"
        renderLink={(item, className) => (
          <Link
            href={item.href}
            aria-current={item.active ? 'page' : undefined}
            className={className}
          >
            <span>{item.label}</span>
          </Link>
        )}
      />
      <div className="flex flex-1 flex-col">
        <Header
          title={title}
          subtitle={subtitle}
          actions={
            <div className="flex items-center gap-2">
              <NotificationsBellButton portalHint="citizen" />
              <Badge variant="info">Citizen Portal</Badge>
              <SignOutButton />
            </div>
          }
        />
        <main id="main-content" className="flex-1 p-6">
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
      title: 'Public Portal',
      items: [
        { label: 'Portal Directory', href: '/', active: pathname === '/' },
        { label: 'Citizen Portal', href: '/citizen', active: pathname === '/citizen' },
      ],
    },
  ];

  return (
    <div data-theme="dark" className="min-h-screen bg-[var(--cl-bg)] text-[var(--cl-text)] lg:flex">
      <Sidebar
        brandTitle="CivicLens Command"
        brandSubtitle="Municipal Operations & Governance"
        sections={sections}
        footer="Server-enforced RBAC active"
        renderLink={(item, className) => (
          <Link
            href={item.href}
            aria-current={item.active ? 'page' : undefined}
            className={className}
          >
            <span className="truncate">{item.label}</span>
            {item.badge ? (
              <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px]">
                {item.badge}
              </span>
            ) : null}
          </Link>
        )}
      />
      <div className="flex flex-1 flex-col">
        <Header
          title={title}
          subtitle={subtitle}
          actions={
            <div className="flex items-center gap-2">
              <NotificationsBellButton portalHint="command" />
              <Badge variant="warning">{badgeLabel}</Badge>
              <SignOutButton />
            </div>
          }
        />
        <main id="main-content" className="flex-1 p-6">
          {children}
        </main>
      </div>
    </div>
  );
}

export function DepartmentDashboardFoundation({ slug }: { slug: DepartmentSlug }) {
  const dept = getDepartmentBySlug(slug);
  if (!dept) {
    return null;
  }

  return (
    <CommandShell
      title={`${dept.name} Dashboard`}
      subtitle={`Department Code: ${dept.code} • Target SLA: ${dept.slaTargetHours}h`}
      badgeLabel={dept.code}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{dept.name} — Authorized Operations Workspace</CardTitle>
            <CardDescription>{dept.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="text-xs uppercase text-[var(--cl-text-muted)]">Department ID</div>
                <div className="mt-1 font-mono text-xs">{dept.id}</div>
              </div>
              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="text-xs uppercase text-[var(--cl-text-muted)]">Category Key</div>
                <div className="mt-1 font-mono text-xs">{dept.category}</div>
              </div>
              <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4">
                <div className="text-xs uppercase text-[var(--cl-text-muted)]">SLA Target</div>
                <div className="mt-1 text-base font-semibold">{dept.slaTargetHours} hours</div>
              </div>
            </div>
          </CardContent>
        </Card>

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
