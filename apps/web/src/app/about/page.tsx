import type { Metadata } from 'next';
import Link from 'next/link';
import { PRODUCTION_SITE_URL, SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'About CivicLens',
  description:
    'Learn how CivicLens connects citizens and municipal departments for transparent civic issue reporting, prioritization, and resolution.',
  alternates: {
    canonical: '/about',
  },
  openGraph: {
    title: `About ${SITE_NAME}`,
    description:
      'Learn how CivicLens connects citizens and municipal departments for transparent civic issue reporting, prioritization, and resolution.',
    url: `${PRODUCTION_SITE_URL}/about`,
  },
};

const PUBLIC_DEPARTMENTS = [
  {
    name: 'Roads & Infrastructure',
    summary: 'Potholes, damaged pavements, and street surface hazards.',
    accent: 'bg-[#EEE9FF] text-[#6C4CF1]',
  },
  {
    name: 'Solid Waste Management',
    summary: 'Missed waste pickups, overflowing bins, and illegal dumping.',
    accent: 'bg-[#EAF2FF] text-[#235DC2]',
  },
  {
    name: 'Water & Drainage',
    summary: 'Water supply leaks, blocked drains, and localized flooding.',
    accent: 'bg-[#E6F8F1] text-[#147A59]',
  },
  {
    name: 'Electricity & Streetlights',
    summary: 'Broken streetlights and public electrical safety hazards.',
    accent: 'bg-[#FFF3DF] text-[#A66300]',
  },
  {
    name: 'Environment & Parks',
    summary: 'Fallen trees, green space maintenance, and urban environmental care.',
    accent: 'bg-[#E6F8F1] text-[#147A59]',
  },
  {
    name: 'Traffic & Mobility',
    summary: 'Malfunctioning signals, damaged signage, and pedestrian crossing safety.',
    accent: 'bg-[#FEECEC] text-[#B4232A]',
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#F7F8FC] text-[#20243A]">
      <header className="border-b border-[#E8EAF2] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#6C4CF1] to-[#3985F7] text-sm font-bold text-white shadow-xs">
              C
            </span>
            <span className="text-lg font-bold tracking-tight text-[#20243A]">CivicLens</span>
          </Link>

          <nav
            className="flex items-center gap-3 text-sm font-semibold"
            aria-label="About navigation"
          >
            <Link href="/about" className="text-[#6C4CF1]">
              About Us
            </Link>
            <Link
              href="/login"
              className="rounded-xl border border-[#E8EAF2] bg-white px-4 py-2 text-[#20243A] transition-colors hover:bg-[#F7F8FC]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-xl bg-[#6C4CF1] px-4 py-2 text-white shadow-xs transition-colors hover:bg-[#5B3CE0]"
            >
              Register
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
        <section className="rounded-3xl bg-gradient-to-br from-[#6C4CF1] via-[#5960F5] to-[#3985F7] p-8 text-white shadow-sm sm:p-12">
          <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            About CivicLens
          </span>
          <h1 className="mt-4 max-w-3xl text-3xl font-extrabold tracking-tight sm:text-5xl">
            Clear Civic Reporting & Trackable Resolution.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/90 sm:text-lg">
            CivicLens connects residents directly with municipal departments so everyday civic
            issues are documented, prioritized, and tracked transparently from submission to
            resolution.
          </p>
        </section>

        <section className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[#E8EAF2] bg-white p-7 shadow-xs">
            <h2 className="text-xl font-bold tracking-tight text-[#20243A]">
              Why CivicLens Exists
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#73788C]">
              Public issues often go unresolved when residents do not know which department is
              responsible or cannot follow progress after reporting. CivicLens gives every complaint
              a clear owner and timeline.
            </p>
          </div>
          <div className="rounded-2xl border border-[#E8EAF2] bg-white p-7 shadow-xs">
            <h2 className="text-xl font-bold tracking-tight text-[#20243A]">
              How Citizens Report Problems
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#73788C]">
              Submit reports with exact location details and supporting photos, receive a unique
              reference ID, and follow status updates as municipal teams review and resolve each
              issue.
            </p>
          </div>
          <div className="rounded-2xl border border-[#E8EAF2] bg-white p-7 shadow-xs">
            <h2 className="text-xl font-bold tracking-tight text-[#20243A]">
              How Departments Manage Complaints
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#73788C]">
              Authorized municipal officers review incoming reports by department, prioritize urgent
              hazards, assign field teams, and update resolution milestones within SLA targets.
            </p>
          </div>
          <div className="rounded-2xl border border-[#E8EAF2] bg-white p-7 shadow-xs">
            <h2 className="text-xl font-bold tracking-tight text-[#20243A]">
              Transparency & Accountability
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#73788C]">
              Every status transition is recorded in a chronological timeline with notifications,
              giving residents clear visibility without guesswork.
            </p>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-bold tracking-tight text-[#20243A]">
            Supported Civic Categories
          </h2>
          <p className="mt-1 text-sm text-[#73788C]">
            Six dedicated municipal service areas routed directly to the right department.
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PUBLIC_DEPARTMENTS.map((dept) => (
              <div
                key={dept.name}
                className="rounded-2xl border border-[#E8EAF2] bg-white p-6 shadow-xs transition-shadow hover:shadow-md"
              >
                <span
                  className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${dept.accent}`}
                >
                  {dept.name}
                </span>
                <p className="mt-3 text-sm leading-relaxed text-[#73788C]">{dept.summary}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#E8EAF2] bg-white p-8 shadow-xs sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-[#20243A]">Ready to report an issue?</h2>
            <p className="mt-1 text-sm text-[#73788C]">
              Submit a civic report or sign in to track your existing complaints.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/citizen/complaints/new"
              className="cl-focusable inline-flex min-h-11 items-center rounded-xl bg-[#6C4CF1] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#5B3CE0]"
            >
              Report an Issue →
            </Link>
            <Link
              href="/login"
              className="cl-focusable inline-flex min-h-11 items-center rounded-xl border border-[#E8EAF2] bg-white px-5 py-2.5 text-sm font-semibold text-[#20243A] transition-colors hover:bg-[#F7F8FC]"
            >
              Sign In
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
