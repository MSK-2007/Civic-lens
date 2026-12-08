import Link from 'next/link';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Header,
} from '@civiclens/design-system';
import { DEPARTMENT_SEED_DATA } from '@civiclens/business-logic';
import { SystemStatusCard } from '@/components/SystemStatusCard';

export default function HomePage() {
  return (
    <div data-theme="light" className="min-h-screen bg-[var(--cl-bg)] text-[var(--cl-text)]">
      <Header
        title="CivicLens"
        subtitle="Smart Public Issue Prioritization & Management System — Phase 01 Foundation"
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="inline-flex h-9 items-center rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface)] px-3 text-sm font-medium hover:bg-[var(--cl-surface-muted)]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="inline-flex h-9 items-center rounded-md bg-[var(--cl-primary)] px-3 text-sm font-medium text-[var(--cl-primary-fg)] hover:bg-[var(--cl-primary-hover)]"
            >
              Register
            </Link>
          </div>
        }
      />

      <main id="main-content" className="mx-auto max-w-6xl space-y-8 p-6">
        <section className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader>
              <CardTitle>Citizen Portal</CardTitle>
              <CardDescription>Accessible light-mode public reporting interface</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-[var(--cl-text-muted)]">
                Foundation routes for citizen issue intake and complaint tracking.
              </p>
              <Link href="/citizen" className="inline-block font-semibold text-[var(--cl-primary)]">
                Open Citizen Portal →
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Central Command</CardTitle>
              <CardDescription>Dark navy operational command workspace</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-[var(--cl-text-muted)]">
                Unified overview across all six municipal departments.
              </p>
              <Link
                href="/dashboard"
                className="inline-flex items-center font-semibold text-[var(--cl-primary)]"
              >
                Open Command Dashboard →
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Administrator Portal</CardTitle>
              <CardDescription>Role governance & department assignments</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-[var(--cl-text-muted)]">
                Protected by server-side RBAC and PostgreSQL Row Level Security.
              </p>
              <Link href="/admin" className="inline-block font-semibold text-[var(--cl-primary)]">
                Open Admin Portal →
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Account Settings</CardTitle>
              <CardDescription>Profile and notification preferences</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-[var(--cl-text-muted)]">
                Manage personal profile metadata without privilege escalation risk.
              </p>
              <Link
                href="/settings"
                className="inline-block font-semibold text-[var(--cl-primary)]"
              >
                Open Settings →
              </Link>
            </CardContent>
          </Card>
        </section>

        <SystemStatusCard />

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Six Core Civic Departments</h2>
            <Badge variant="neutral">Authoritative Seed Catalog</Badge>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DEPARTMENT_SEED_DATA.map((dept) => (
              <Card key={dept.id}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>{dept.name}</CardTitle>
                    <Badge variant="info">{dept.code}</Badge>
                  </div>
                  <CardDescription>SLA Target: {dept.slaTargetHours} hours</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p className="text-[var(--cl-text-muted)]">{dept.description}</p>
                  <Link
                    href={`/dashboard/${dept.slug}`}
                    className="inline-block font-medium text-[var(--cl-primary)] hover:underline"
                  >
                    Department Dashboard →
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
