import type { Metadata } from 'next';
import Link from 'next/link';
import { StaggeredMenu } from '@/components/StaggeredMenu';
import { SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'About Us',
  description:
    'Learn what CivicLens is, why it exists, how citizens report civic issues, and how transparent complaint tracking improves accountability.',
  alternates: {
    canonical: '/about',
  },
};

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#000000]">
      {/* Mobile Navigation (< md) */}
      <div className="md:hidden">
        <StaggeredMenu
          position="right"
          colors={['#000000', '#FF3000']}
          accentColor="#FF3000"
          brandTag="CL"
          brandTitle={SITE_NAME}
          menuButtonColor="#FFFFFF"
          openMenuButtonColor="#000000"
          displaySocials={false}
          displayItemNumbering={true}
          items={[
            { label: 'Home', ariaLabel: 'Go to CivicLens home page', link: '/' },
            { label: 'About Us', ariaLabel: 'Learn about CivicLens', link: '/about', active: true },
            {
              label: 'Report Issue',
              ariaLabel: 'Report a civic issue',
              link: '/citizen/complaints/new',
            },
            { label: 'Citizen Portal', ariaLabel: 'Open Citizen Portal', link: '/citizen' },
            { label: 'Sign In', ariaLabel: 'Sign in to CivicLens', link: '/login' },
            { label: 'Register', ariaLabel: 'Create a citizen account', link: '/register' },
          ]}
        />
      </div>

      {/* Desktop Header (>= md) */}
      <header className="hidden border-b-4 border-[#000000] bg-[#FFFFFF] md:block">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href="/" className="cl-focusable flex items-center gap-3">
            <span className="border-2 border-[#000000] bg-[#FF3000] px-2.5 py-1 font-mono text-xs font-black tracking-[0.16em] text-[#000000] uppercase">
              CL
            </span>
            <span className="text-lg font-black tracking-tight uppercase">{SITE_NAME}</span>
          </Link>

          <nav aria-label="Public Top Navigation" className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#F2F2F2]"
            >
              Home
            </Link>
            <Link
              href="/about"
              aria-current="page"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#F2F2F2] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase"
            >
              About Us
            </Link>
            <Link
              href="/login"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
            >
              Sign In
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

      <main id="main-content" className="mx-auto max-w-6xl space-y-10 px-5 py-10 sm:px-8 lg:py-14">
        <section className="border-4 border-[#000000] bg-[#FFFFFF] p-6 sm:p-10">
          <span className="inline-block border-2 border-[#000000] bg-[#FF3000] px-2.5 py-1 font-mono text-xs font-black tracking-[0.14em] text-[#000000] uppercase">
            About CivicLens
          </span>
          <h1 className="mt-5 text-4xl leading-[0.98] font-black tracking-tight uppercase sm:text-5xl">
            Clear Civic Reporting &amp; Trackable Resolution.
          </h1>
          <p className="mt-4 max-w-3xl text-base font-medium leading-relaxed text-[#000000]/85">
            CivicLens is a Smart Civic Issue Reporting and Management System designed to connect
            citizens with municipal departments through structured complaint submission and
            transparent status tracking.
          </p>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <div className="border-2 border-[#000000] bg-[#FFFFFF] p-6">
            <h2 className="border-b-2 border-[#000000] pb-2 text-lg font-black tracking-tight uppercase">
              Why CivicLens Exists
            </h2>
            <p className="mt-3 text-sm font-medium leading-relaxed text-[#000000]/85">
              Everyday public problems—damaged roads, water leaks, uncollected waste, power outages,
              or traffic hazards—are harder to resolve when reports lack clear details or citizens
              cannot see progress. CivicLens provides one straightforward platform for submitting
              accurate reports and following updates.
            </p>
          </div>

          <div className="border-2 border-[#000000] bg-[#F2F2F2] p-6">
            <h2 className="border-b-2 border-[#000000] pb-2 text-lg font-black tracking-tight uppercase">
              How Citizens Report Problems
            </h2>
            <p className="mt-3 text-sm font-medium leading-relaxed text-[#000000]/85">
              Citizens select a service category, describe the issue, add location details and
              supporting photos or documents, and receive a unique complaint reference number. Every
              update appears inside the citizen portal with timestamps and notifications.
            </p>
          </div>

          <div className="border-2 border-[#000000] bg-[#F2F2F2] p-6">
            <h2 className="border-b-2 border-[#000000] pb-2 text-lg font-black tracking-tight uppercase">
              How Departments Manage Complaints
            </h2>
            <p className="mt-3 text-sm font-medium leading-relaxed text-[#000000]/85">
              Complaints are routed to six service areas—Roads, Water, Waste Management,
              Electricity, Environment, and Traffic—where authorized staff can review details,
              assign work, update status, and monitor response timelines.
            </p>
          </div>

          <div className="border-2 border-[#000000] bg-[#FFFFFF] p-6">
            <h2 className="border-b-2 border-[#000000] pb-2 text-lg font-black tracking-tight uppercase">
              Transparency &amp; Accountability
            </h2>
            <p className="mt-3 text-sm font-medium leading-relaxed text-[#000000]/85">
              Every status change is recorded in an append-only history trail, giving residents a
              verifiable record of actions taken from initial submission through resolution.
            </p>
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 border-4 border-[#000000] bg-[#000000] p-6 text-[#FFFFFF]">
          <div>
            <h2 className="text-xl font-black tracking-tight uppercase">Ready to get started?</h2>
            <p className="mt-1 text-sm text-[#FFFFFF]/80">
              Submit a new civic report or open the citizen portal to track an existing complaint.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/citizen/complaints/new"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#FF3000] bg-[#FF3000] px-5 py-2 text-xs font-black tracking-[0.14em] text-[#000000] uppercase hover:bg-[#FFFFFF] hover:border-[#FFFFFF]"
            >
              Report an Issue
            </Link>
            <Link
              href="/citizen"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#FFFFFF] bg-[#000000] px-5 py-2 text-xs font-bold tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FFFFFF] hover:text-[#000000]"
            >
              Citizen Portal
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
