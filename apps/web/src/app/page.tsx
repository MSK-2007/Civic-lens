import type { Metadata } from 'next';
import Link from 'next/link';
import { SectionHeader } from '@civiclens/design-system';
import { DEPARTMENT_SEED_DATA } from '@civiclens/business-logic';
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

const CITIZEN_FEATURES = [
  {
    code: '01',
    title: 'Report Civic Issues',
    description: 'Submit clear descriptions of local infrastructure or public service problems.',
  },
  {
    code: '02',
    title: 'Select Department',
    description: 'Route your complaint directly to the relevant municipal service area.',
  },
  {
    code: '03',
    title: 'Upload Evidence',
    description: 'Attach supporting photographs and documents securely with your report.',
  },
  {
    code: '04',
    title: 'Submit Location',
    description: 'Provide street address, landmark, ward, and GPS coordinates for faster response.',
  },
  {
    code: '05',
    title: 'Track Complaint Status',
    description: 'Monitor live resolution progress from submission to completion.',
  },
  {
    code: '06',
    title: 'View History & Updates',
    description: 'Inspect the complete timestamped timeline of updates on every complaint.',
  },
  {
    code: '07',
    title: 'Receive Notifications',
    description: 'Get timely alerts whenever your complaint status changes.',
  },
  {
    code: '08',
    title: 'AI-Assisted Insights',
    description: 'View advisory issue categorization and similar-report checks during intake.',
  },
] as const;

const PUBLIC_ISSUE_LABELS: Record<string, string> = {
  roads_infrastructure: 'Roads',
  water_drainage: 'Water',
  waste_management: 'Waste Management',
  electricity_streetlights: 'Electricity',
  public_spaces_environment: 'Environment',
  traffic_public_safety: 'Traffic',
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
            {
              label: 'Report Issue',
              ariaLabel: 'Report a civic issue',
              link: '/citizen/complaints/new',
            },
            { label: 'Citizen Portal', ariaLabel: 'Open Citizen Portal', link: '/citizen' },
            { label: 'Sign In', ariaLabel: 'Sign in as a citizen', link: '/login' },
            { label: 'Register', ariaLabel: 'Register a citizen account', link: '/register' },
          ]}
        />
      </div>

      {/* Desktop Swiss Institutional Masthead (>= md) */}
      <header className="hidden border-b-4 border-[#000000] bg-[#FFFFFF] md:block">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href="/" className="cl-focusable flex items-center gap-3">
            <span className="border-2 border-[#000000] bg-[#FF3000] px-2.5 py-1 font-mono text-xs font-black tracking-[0.18em] text-[#000000] uppercase">
              CL // 01
            </span>
            <div>
              <span className="text-lg font-black tracking-tight uppercase">CivicLens</span>
              <span className="ml-3 hidden font-mono text-[11px] font-bold tracking-[0.14em] text-[#000000]/70 uppercase lg:inline">
                SMART CIVIC ISSUE REPORTING &amp; MANAGEMENT
              </span>
            </div>
          </Link>

          <nav aria-label="Public Top Navigation" className="flex flex-wrap items-center gap-2">
            <Link
              href="/citizen"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#F2F2F2] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#FF3000]"
            >
              Citizen Portal
            </Link>
            <Link
              href="/login"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
            >
              Register
            </Link>
            <Link
              href="/citizen/complaints/new"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#000000] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
            >
              Report an Issue
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-7xl space-y-14 px-5 py-10 sm:px-8 lg:py-14">
        {/* A. Hero Section */}
        <section
          aria-labelledby="hero-headline"
          className="swiss-grid-pattern border-4 border-[#000000] bg-[#FFFFFF] p-6 sm:p-10"
        >
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <div className="flex flex-wrap items-center gap-3">
                <span className="border-2 border-[#000000] bg-[#FF3000] px-2.5 py-1 font-mono text-xs font-black tracking-[0.16em] text-[#000000] uppercase">
                  SMART CIVIC ISSUE REPORTING &amp; MANAGEMENT SYSTEM
                </span>
                <span className="border-2 border-[#000000] bg-[#FFFFFF] px-2.5 py-1 font-mono text-xs font-bold tracking-[0.12em] uppercase">
                  WEB + ANDROID
                </span>
              </div>

              <h1 id="hero-headline" className="swiss-display text-[#000000]">
                Report Civic Problems. Track Resolution.
              </h1>

              <p className="max-w-2xl text-base font-medium leading-relaxed text-[#000000]/85 sm:text-lg">
                CivicLens helps citizens report public infrastructure issues, attach supporting
                evidence and location details, and track every complaint through transparent
                resolution updates.
              </p>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
                <Link
                  href="/citizen/complaints/new"
                  className="group cl-focusable cl-mechanical inline-flex min-h-12 items-center justify-between gap-4 border-2 border-[#000000] bg-[#000000] px-6 py-3 text-xs font-black tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
                >
                  <span>Report an Issue</span>
                  <span aria-hidden="true" className="cl-rotate-plus font-mono text-base">
                    +
                  </span>
                </Link>
                <Link
                  href="/citizen"
                  className="cl-focusable cl-mechanical inline-flex min-h-12 items-center justify-center border-2 border-[#000000] bg-[#F2F2F2] px-6 py-3 text-xs font-black tracking-[0.14em] text-[#000000] uppercase hover:bg-[#FF3000]"
                >
                  Open Citizen Portal →
                </Link>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 lg:col-span-4">
              <div className="border-2 border-[#000000] bg-[#000000] p-5 text-[#FFFFFF]">
                <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#FF3000] uppercase">
                  01 // CITIZEN INTAKE
                </div>
                <div className="mt-3 text-3xl font-black tracking-tight uppercase">
                  TRACKABLE ID
                </div>
                <p className="mt-2 text-xs font-medium leading-relaxed text-[#FFFFFF]/85">
                  Every submitted report receives a unique complaint reference number so you can
                  follow status changes and full history.
                </p>
              </div>

              <div className="swiss-dots border-2 border-[#000000] bg-[#F2F2F2] p-5 text-[#000000]">
                <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-[#000000] uppercase">
                  02 // PUBLIC COVERAGE
                </div>
                <div className="mt-2 text-3xl font-black tracking-tight tabular-nums">
                  06 CATEGORIES
                </div>
                <p className="mt-2 text-xs font-medium leading-relaxed text-[#000000]/80">
                  Covering Roads, Water, Waste Management, Electricity, Environment, and Traffic
                  issues across your city.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* B. About CivicLens */}
        <section id="about" aria-labelledby="about-heading" className="space-y-6">
          <SectionHeader
            number="01"
            title="About CivicLens"
            subtitle="Connecting citizens with municipal departments for faster, transparent civic issue resolution."
          />

          <div className="grid gap-6 md:grid-cols-2">
            <div className="border-2 border-[#000000] bg-[#FFFFFF] p-6">
              <div className="font-mono text-xs font-black tracking-[0.14em] text-[#FF3000] uppercase">
                WHY CIVICLENS EXISTS
              </div>
              <h3 id="about-heading" className="mt-2 text-xl font-black tracking-tight uppercase">
                Clear Reporting Without Guesswork
              </h3>
              <p className="mt-3 text-sm font-medium leading-relaxed text-[#000000]/85">
                Public problems such as damaged roads, water leaks, uncollected waste, or failed
                streetlights often go unresolved when citizens do not know where to report them or
                cannot see whether action is underway. CivicLens gives residents one structured
                place to submit accurate reports and follow their progress.
              </p>
            </div>

            <div className="border-2 border-[#000000] bg-[#F2F2F2] p-6">
              <div className="font-mono text-xs font-black tracking-[0.14em] text-[#000000] uppercase">
                TRANSPARENCY &amp; ACCOUNTABILITY
              </div>
              <h3 className="mt-2 text-xl font-black tracking-tight uppercase">
                End-to-End Complaint Tracking
              </h3>
              <p className="mt-3 text-sm font-medium leading-relaxed text-[#000000]/85">
                Each complaint is assigned a unique reference number, routed to the appropriate
                service department, and recorded with a timestamped history of every status update.
                Citizens stay informed from initial submission through final resolution.
              </p>
            </div>
          </div>
        </section>

        {/* C. Citizen Features */}
        <section id="features" aria-labelledby="features-heading" className="space-y-6">
          <SectionHeader
            number="02"
            title="Citizen Features"
            subtitle="Everything residents need to report local issues and stay updated on resolution."
          />

          <div id="features-heading" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CITIZEN_FEATURES.map((feature) => (
              <div
                key={feature.code}
                className="flex flex-col justify-between border-2 border-[#000000] bg-[#FFFFFF] p-5"
              >
                <div>
                  <div className="flex items-center justify-between border-b-2 border-[#000000] pb-2">
                    <span className="font-mono text-xs font-black uppercase">
                      F // {feature.code}
                    </span>
                    <span aria-hidden="true" className="h-2.5 w-2.5 bg-[#FF3000]" />
                  </div>
                  <h3 className="mt-3 text-base font-black tracking-tight uppercase">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-xs font-medium leading-relaxed text-[#000000]/80">
                    {feature.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* D. Supported Civic Issues */}
        <section id="issues" aria-labelledby="issues-heading" className="space-y-6">
          <SectionHeader
            number="03"
            title="Supported Civic Issues"
            subtitle="Select the service category that matches the public problem you want to report."
          />

          <div id="issues-heading" className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {DEPARTMENT_SEED_DATA.map((dept, index) => {
              const publicLabel = PUBLIC_ISSUE_LABELS[dept.category] ?? dept.name;
              return (
                <Link
                  key={dept.id}
                  href="/citizen/complaints/new"
                  className="group cl-focusable cl-mechanical flex flex-col justify-between border-2 border-[#000000] bg-[#FFFFFF] p-5 hover:bg-[#F2F2F2]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 border-b-2 border-[#000000] pb-2.5">
                      <span className="font-mono text-xs font-black uppercase">
                        {`${String(index + 1).padStart(2, '0')} // ${dept.code}`}
                      </span>
                      <span className="border-2 border-[#000000] bg-[#FF3000] px-2 py-0.5 font-mono text-[11px] font-black text-[#000000] uppercase">
                        {publicLabel}
                      </span>
                    </div>
                    <h3 className="mt-3 text-lg font-black tracking-tight uppercase">
                      {publicLabel}
                    </h3>
                    <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#000000]/80">
                      {dept.description}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#000000]/20 pt-2.5 font-mono text-[11px] font-bold uppercase">
                    <span>{dept.name}</span>
                    <span className="group-hover:translate-x-1">REPORT ISSUE →</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </main>

      {/* G. Footer */}
      <footer className="mt-12 border-t-4 border-[#000000] bg-[#000000] text-[#FFFFFF]">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 md:grid-cols-3">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="border-2 border-[#FFFFFF] bg-[#FF3000] px-2 py-0.5 font-mono text-xs font-black text-[#000000] uppercase">
                CL // 01
              </span>
              <span className="text-base font-black tracking-tight uppercase">CivicLens</span>
            </div>
            <p className="text-xs font-medium leading-relaxed text-[#FFFFFF]/80">
              Smart Civic Issue Reporting &amp; Management System helping citizens report civic
              problems and track their resolution.
            </p>
          </div>

          <div className="space-y-2">
            <div className="font-mono text-xs font-black tracking-[0.14em] text-[#FF3000] uppercase">
              Citizen Links
            </div>
            <ul className="space-y-1.5 text-xs font-bold uppercase">
              <li>
                <Link href="/citizen/complaints/new" className="hover:text-[#FF3000]">
                  Report an Issue
                </Link>
              </li>
              <li>
                <Link href="/citizen" className="hover:text-[#FF3000]">
                  Citizen Portal
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-[#FF3000]">
                  Citizen Sign In
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-[#FF3000]">
                  Create Citizen Account
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="font-mono text-xs font-black tracking-[0.14em] text-[#FF3000] uppercase">
              Privacy &amp; Terms
            </div>
            <p className="text-xs font-medium leading-relaxed text-[#FFFFFF]/80">
              Citizen accounts require acceptance of CivicLens Terms of Service and Privacy Policy
              during registration. Submitted complaint details and attachments are protected with
              authenticated access controls.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
