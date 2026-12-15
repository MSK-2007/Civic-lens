import type { Metadata } from 'next';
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
import { SystemStatusCard } from '@/components/SystemStatusCard';
import { StaggeredMenu } from '@/components/StaggeredMenu';
import { buildPublicJsonLdGraph, SITE_DESCRIPTION, SITE_TITLE } from '@/lib/seo';

export const metadata: Metadata = {
  title: {
    absolute: SITE_TITLE,
  },
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: '/',
  },
};

export default function HomePage() {
  const jsonLd = buildPublicJsonLdGraph();

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#000000]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Mobile Swiss StaggeredMenu (< md) */}
      <div className="md:hidden">
        <StaggeredMenu
          position="right"
          colors={['#000000', '#FF3000']}
          accentColor="#FF3000"
          brandTag="CL // 01"
          brandTitle="CivicLens"
          menuButtonColor="#FFFFFF"
          openMenuButtonColor="#000000"
          displaySocials={false}
          displayItemNumbering={true}
          items={[
            { label: 'Home', ariaLabel: 'Go to CivicLens home page', link: '/', active: true },
            { label: 'Sign In', ariaLabel: 'Sign in to CivicLens', link: '/login' },
            { label: 'Register', ariaLabel: 'Register a citizen account', link: '/register' },
            { label: 'Citizen', ariaLabel: 'Open Citizen Portal', link: '/citizen' },
            { label: 'Command', ariaLabel: 'Open Command Center', link: '/dashboard' },
            { label: 'Admin', ariaLabel: 'Open Admin Console', link: '/admin' },
          ]}
        />
      </div>

      {/* Desktop Swiss Institutional Masthead (>= md) */}
      <header className="hidden border-b-4 border-[#000000] bg-[#FFFFFF] md:block">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="border-2 border-[#000000] bg-[#FF3000] px-2.5 py-1 font-mono text-xs font-black tracking-[0.18em] text-[#000000] uppercase">
              CL // 01
            </span>
            <div>
              <span className="text-lg font-black tracking-tight uppercase">CivicLens</span>
              <span className="ml-3 hidden font-mono text-[11px] font-bold tracking-[0.14em] text-[#000000]/70 uppercase lg:inline">
                MUNICIPAL GRIEVANCE &amp; SLA COMMAND
              </span>
            </div>
          </div>

          <nav aria-label="Public Top Navigation" className="flex flex-wrap items-center gap-2">
            <Link
              href="/login"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#000000] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
            >
              Register Citizen
            </Link>
            <Link
              href="/dashboard"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#F2F2F2] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#FF3000]"
            >
              Command
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-7xl space-y-12 px-5 py-10 sm:px-8 lg:py-14">
        {/* Hero: Asymmetric 12-Column Swiss Poster Grid */}
        <section
          aria-labelledby="hero-headline"
          className="swiss-grid-pattern border-4 border-[#000000] bg-[#FFFFFF] p-6 sm:p-10"
        >
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <div className="flex flex-wrap items-center gap-3">
                <span className="border-2 border-[#000000] bg-[#FF3000] px-2.5 py-1 font-mono text-xs font-black tracking-[0.16em] text-[#000000] uppercase">
                  SYSTEM // PUBLIC INFRASTRUCTURE
                </span>
                <span className="border-2 border-[#000000] bg-[#FFFFFF] px-2.5 py-1 font-mono text-xs font-bold tracking-[0.12em] uppercase">
                  SUPABASE RLS + AUDIT
                </span>
              </div>

              <h1 id="hero-headline" className="swiss-display text-[#000000]">
                Public Issue Resolution.
              </h1>

              <p className="max-w-2xl text-base font-medium leading-relaxed text-[#000000]/85 sm:text-lg">
                Structured citizen intake, strict departmental jurisdiction boundaries, immutable
                status history, and time-bounded municipal SLA execution across web and Expo
                Android.
              </p>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
                <Link
                  href="/citizen/complaints/new"
                  className="group cl-focusable cl-mechanical inline-flex min-h-12 items-center justify-between gap-4 border-2 border-[#000000] bg-[#000000] px-6 py-3 text-xs font-black tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
                >
                  <span>Submit Civic Report</span>
                  <span aria-hidden="true" className="cl-rotate-plus font-mono text-base">
                    +
                  </span>
                </Link>
                <Link
                  href="/citizen"
                  className="cl-focusable cl-mechanical inline-flex min-h-12 items-center justify-center border-2 border-[#000000] bg-[#FFFFFF] px-6 py-3 text-xs font-black tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
                >
                  Citizen Portal →
                </Link>
                <Link
                  href="/admin"
                  className="cl-focusable cl-mechanical inline-flex min-h-12 items-center justify-center border-2 border-[#000000] bg-[#F2F2F2] px-6 py-3 text-xs font-black tracking-[0.14em] text-[#000000] uppercase hover:bg-[#FF3000]"
                >
                  Admin Oversight
                </Link>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 lg:col-span-4">
              <div className="border-2 border-[#000000] bg-[#000000] p-5 text-[#FFFFFF]">
                <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#FF3000] uppercase">
                  01 // ACCESS ARCHITECTURE
                </div>
                <div className="mt-3 text-3xl font-black tracking-tight tabular-nums">03 ROLES</div>
                <p className="mt-2 text-xs font-medium leading-relaxed text-[#FFFFFF]/80">
                  Citizen, Department Officer, and Administrator isolation enforced server-side via
                  PostgreSQL Row Level Security.
                </p>
              </div>

              <div className="swiss-dots border-2 border-[#000000] bg-[#F2F2F2] p-5 text-[#000000]">
                <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#000000] uppercase">
                  02 // JURISDICTIONAL UNITS
                </div>
                <div className="mt-2 text-3xl font-black tracking-tight tabular-nums">06 DEPTS</div>
                <p className="mt-2 text-xs font-medium leading-relaxed text-[#000000]/80">
                  Dedicated operational queues for Roads, Waste, Water, Electricity, Environment,
                  and Traffic Safety.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 01: Portal Access Index */}
        <section className="space-y-6">
          <SectionHeader
            number="01"
            title="Role-Verified Portals"
            subtitle="Server-verified entry points separated by functional jurisdiction."
          />

          <div className="grid gap-6 md:grid-cols-3">
            <Card className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-black tracking-[0.14em] uppercase">
                    P-01 // CITIZEN
                  </span>
                  <Badge variant="info">Intake</Badge>
                </div>
                <CardTitle>Citizen Services</CardTitle>
                <CardDescription>
                  Submit geo-tagged civic issues, upload evidence attachments, and monitor workflow
                  history.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 border-t-2 border-[#000000] pt-3 text-xs font-semibold">
                  <li>— Structured category & priority intake</li>
                  <li>— Private signed-URL attachment uploads</li>
                  <li>— Real-time status & transition notifications</li>
                </ul>
                <Link
                  href="/citizen"
                  className="cl-focusable cl-mechanical inline-flex min-h-11 w-full items-center justify-between border-2 border-[#000000] bg-[#000000] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
                >
                  <span>Enter Citizen Portal</span>
                  <span>→</span>
                </Link>
              </CardContent>
            </Card>

            <Card pattern="diagonal" muted className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-black tracking-[0.14em] uppercase">
                    P-02 // COMMAND
                  </span>
                  <Badge variant="warning">Department</Badge>
                </div>
                <CardTitle>Central Command</CardTitle>
                <CardDescription>
                  Cross-department queue monitoring, officer dispatch, and strict SLA escalation.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 bg-[#FFFFFF]">
                <ul className="space-y-2 border-t-2 border-[#000000] pt-3 text-xs font-semibold">
                  <li>— Six isolated municipal workspaces</li>
                  <li>— Concurrency-safe officer assignment RPC</li>
                  <li>— Audited workflow transitions & notes</li>
                </ul>
                <Link
                  href="/dashboard"
                  className="cl-focusable cl-mechanical inline-flex min-h-11 w-full items-center justify-between border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
                >
                  <span>Open Command Center</span>
                  <span>→</span>
                </Link>
              </CardContent>
            </Card>

            <Card className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-black tracking-[0.14em] uppercase">
                    P-03 // ADMIN
                  </span>
                  <Badge variant="urgent">Governance</Badge>
                </div>
                <CardTitle>Administrator Governance</CardTitle>
                <CardDescription>
                  Account suspension controls, officer staffing assignments, and append-only audit
                  logs.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2 border-t-2 border-[#000000] pt-3 text-xs font-semibold">
                  <li>— Role promotion & active status controls</li>
                  <li>— Multi-department staffing matrix</li>
                  <li>— System-wide complaint oversight & SLA alerts</li>
                </ul>
                <Link
                  href="/admin"
                  className="cl-focusable cl-mechanical inline-flex min-h-11 w-full items-center justify-between border-2 border-[#000000] bg-[#FF3000] px-4 py-2 text-xs font-black tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
                >
                  <span>Open Admin Console</span>
                  <span>→</span>
                </Link>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Section 02: Six Municipal Departments */}
        <section className="space-y-6">
          <SectionHeader
            number="02"
            title="Six Municipal Departments"
            subtitle="Operational SLAs and routing identifiers defined in the shared business-logic catalog."
          />

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {DEPARTMENT_SEED_DATA.map((dept, index) => (
              <Link
                key={dept.id}
                href={`/dashboard/${dept.slug}`}
                className="group cl-focusable cl-mechanical flex flex-col justify-between border-2 border-[#000000] bg-[#FFFFFF] p-5 hover:bg-[#F2F2F2]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 border-b-2 border-[#000000] pb-2.5">
                    <span className="font-mono text-xs font-black uppercase">
                      {`${String(index + 1).padStart(2, '0')} // ${dept.code}`}
                    </span>
                    <span className="border-2 border-[#000000] bg-[#FF3000] px-2 py-0.5 font-mono text-[11px] font-black text-[#000000]">
                      {dept.slaTargetHours}H SLA
                    </span>
                  </div>
                  <h3 className="mt-3 text-lg font-black tracking-tight uppercase">{dept.name}</h3>
                  <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#000000]/80">
                    {dept.description}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#000000]/20 pt-2.5 font-mono text-[11px] font-bold uppercase">
                  <span>{dept.category}</span>
                  <span className="group-hover:translate-x-1">WORKSPACE →</span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Section 03: Live Diagnostics */}
        <section className="space-y-6">
          <SectionHeader
            number="03"
            title="Live System Status"
            subtitle="Real-time health response from the Next.js API and PostgreSQL backend."
          />
          <SystemStatusCard />
        </section>
      </main>
    </div>
  );
}
