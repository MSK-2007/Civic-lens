import type { Metadata } from 'next';
import Link from 'next/link';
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
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#F0EBFF] text-[#17152B]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Ambient Vibrant Gradient Mesh Background */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
        <div className="absolute -top-32 -left-24 h-96 w-96 rounded-full bg-[#713BFF]/20 blur-3xl" />
        <div className="absolute top-1/4 -right-24 h-[28rem] w-[28rem] rounded-full bg-[#2878FF]/20 blur-3xl" />
        <div className="absolute -bottom-24 left-1/3 h-80 w-80 rounded-full bg-[#19C7B5]/20 blur-3xl" />
      </div>

      {/* Mobile Navigation (< md) */}
      <div className="relative z-40 md:hidden">
        <StaggeredMenu
          position="right"
          colors={['#713BFF', '#2878FF', '#19C7B5']}
          accentColor="#713BFF"
          brandTag="CL"
          brandTitle="CIVICLENS"
          menuButtonColor="#FFFFFF"
          openMenuButtonColor="#17152B"
          displaySocials={false}
          displayItemNumbering={false}
          items={[
            { label: 'About Us', ariaLabel: 'About CivicLens', link: '/about' },
            { label: 'Sign In', ariaLabel: 'Sign in to CivicLens', link: '/login' },
            { label: 'Register', ariaLabel: 'Register a citizen account', link: '/register' },
          ]}
        />
      </div>

      {/* Desktop Navigation Bar (>= md) */}
      <header className="relative z-20 hidden border-b border-[#17152B]/10 bg-[#FFFFFF]/85 backdrop-blur-md md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4 sm:px-8">
          <Link href="/" className="cl-focusable flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#713BFF] via-[#2878FF] to-[#19C7B5] text-xs font-black tracking-wider text-[#FFFFFF] shadow-md shadow-[#713BFF]/25">
              CL
            </span>
            <span className="text-lg font-black tracking-tight text-[#17152B] uppercase">
              CIVICLENS
            </span>
          </Link>

          <nav aria-label="Primary Navigation" className="flex items-center gap-3">
            <Link
              href="/about"
              className="cl-focusable inline-flex min-h-11 items-center rounded-xl px-4 py-2 text-xs font-bold tracking-[0.08em] text-[#17152B] uppercase transition hover:bg-[#F0EBFF] hover:text-[#713BFF]"
            >
              About Us
            </Link>
            <Link
              href="/login"
              className="cl-focusable inline-flex min-h-11 items-center rounded-xl border-2 border-[#17152B]/15 bg-[#FFFFFF] px-5 py-2 text-xs font-bold tracking-[0.08em] text-[#17152B] uppercase transition hover:border-[#713BFF] hover:text-[#713BFF]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="cl-focusable inline-flex min-h-11 items-center rounded-xl bg-gradient-to-r from-[#713BFF] to-[#2878FF] px-5 py-2 text-xs font-bold tracking-[0.08em] text-[#FFFFFF] uppercase shadow-md shadow-[#713BFF]/25 transition hover:from-[#2878FF] hover:to-[#19C7B5]"
            >
              Register
            </Link>
          </nav>
        </div>
      </header>

      {/* Single Vibrant Hero Section */}
      <main
        id="main-content"
        className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-12 sm:px-8 lg:py-20"
      >
        <section
          aria-labelledby="hero-headline"
          className="grid w-full items-center gap-10 lg:grid-cols-12 lg:gap-12"
        >
          <div className="space-y-7 lg:col-span-7">
            <h1
              id="hero-headline"
              className="text-4xl leading-[0.98] font-black tracking-tight text-[#17152B] uppercase sm:text-6xl lg:text-[4.25rem]"
            >
              REPORT CIVIC PROBLEMS.{' '}
              <span className="bg-gradient-to-r from-[#713BFF] via-[#2878FF] to-[#19C7B5] bg-clip-text text-transparent">
                GET THEM RESOLVED.
              </span>
            </h1>

            <p className="max-w-xl text-base font-medium leading-relaxed text-[#17152B]/80 sm:text-xl">
              Report problems in your city and track their progress in one place.
            </p>

            <div className="flex flex-col gap-3.5 pt-2 sm:flex-row sm:items-center">
              <Link
                href="/citizen/complaints/new"
                className="cl-focusable inline-flex min-h-13 items-center justify-center rounded-2xl bg-gradient-to-r from-[#713BFF] via-[#2878FF] to-[#19C7B5] px-8 py-4 text-xs font-black tracking-[0.12em] text-[#FFFFFF] uppercase shadow-lg shadow-[#713BFF]/30 transition hover:scale-[1.01] hover:from-[#FF5B5B] hover:to-[#713BFF]"
              >
                REPORT AN ISSUE
              </Link>
              <Link
                href="/login"
                className="cl-focusable inline-flex min-h-13 items-center justify-center rounded-2xl border-2 border-[#17152B]/15 bg-[#FFFFFF] px-8 py-4 text-xs font-black tracking-[0.12em] text-[#17152B] uppercase shadow-sm transition hover:border-[#713BFF] hover:bg-[#FFD84D] hover:text-[#17152B]"
              >
                SIGN IN
              </Link>
            </div>
          </div>

          {/* Purely Visual Civic & Abstract Geometric Artwork */}
          <div
            aria-hidden="true"
            className="relative flex items-center justify-center lg:col-span-5"
          >
            <div className="relative w-full max-w-md overflow-hidden rounded-3xl border-2 border-[#FFFFFF] bg-gradient-to-br from-[#17152B] via-[#251E4A] to-[#17152B] p-6 shadow-2xl shadow-[#713BFF]/25">
              <svg
                viewBox="0 0 400 340"
                className="h-auto w-full"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                {/* Background Glowing Orbs */}
                <circle cx="320" cy="70" r="46" fill="#FFD84D" />
                <circle cx="88" cy="76" r="56" fill="#713BFF" fillOpacity="0.45" />
                <circle cx="290" cy="240" r="70" fill="#19C7B5" fillOpacity="0.3" />

                {/* Abstract City Skyline Blocks */}
                <rect x="28" y="168" width="58" height="140" rx="12" fill="#2878FF" />
                <rect x="96" y="128" width="74" height="180" rx="14" fill="#713BFF" />
                <rect x="180" y="152" width="66" height="156" rx="12" fill="#19C7B5" />
                <rect x="256" y="114" width="64" height="194" rx="14" fill="#FF5B5B" />
                <rect x="330" y="182" width="46" height="126" rx="10" fill="#FFD84D" />

                {/* Window Accents */}
                <rect
                  x="114"
                  y="150"
                  width="14"
                  height="14"
                  rx="4"
                  fill="#FFFFFF"
                  fillOpacity="0.85"
                />
                <rect x="138" y="150" width="14" height="14" rx="4" fill="#FFD84D" />
                <rect
                  x="114"
                  y="176"
                  width="14"
                  height="14"
                  rx="4"
                  fill="#FFFFFF"
                  fillOpacity="0.55"
                />
                <rect
                  x="138"
                  y="176"
                  width="14"
                  height="14"
                  rx="4"
                  fill="#FFFFFF"
                  fillOpacity="0.85"
                />

                <rect
                  x="272"
                  y="138"
                  width="14"
                  height="14"
                  rx="4"
                  fill="#FFFFFF"
                  fillOpacity="0.9"
                />
                <rect x="294" y="138" width="14" height="14" rx="4" fill="#FFD84D" />
                <rect
                  x="272"
                  y="164"
                  width="14"
                  height="14"
                  rx="4"
                  fill="#FFFFFF"
                  fillOpacity="0.65"
                />
                <rect
                  x="294"
                  y="164"
                  width="14"
                  height="14"
                  rx="4"
                  fill="#FFFFFF"
                  fillOpacity="0.9"
                />

                {/* Civic Location Pin & Pulse */}
                <circle cx="213" cy="88" r="36" fill="#FFFFFF" fillOpacity="0.16" />
                <path
                  d="M213 44C193.67 44 178 59.67 178 79C178 104.25 213 136 213 136C213 136 248 104.25 248 79C248 59.67 232.33 44 213 44Z"
                  fill="#FF5B5B"
                />
                <circle cx="213" cy="79" r="13" fill="#FFFFFF" />

                {/* Horizon Road Ribbon */}
                <rect
                  x="16"
                  y="294"
                  width="368"
                  height="22"
                  rx="11"
                  fill="#FFFFFF"
                  fillOpacity="0.95"
                />
                <rect x="44" y="302" width="44" height="6" rx="3" fill="#713BFF" />
                <rect x="112" y="302" width="44" height="6" rx="3" fill="#2878FF" />
                <rect x="180" y="302" width="44" height="6" rx="3" fill="#19C7B5" />
                <rect x="248" y="302" width="44" height="6" rx="3" fill="#FFD84D" />
                <rect x="316" y="302" width="40" height="6" rx="3" fill="#FF5B5B" />
              </svg>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Colorful Footer */}
      <footer className="relative z-10 bg-[#17152B] text-[#FFFFFF]">
        <div
          aria-hidden="true"
          className="h-1.5 w-full bg-gradient-to-r from-[#713BFF] via-[#2878FF] via-[#19C7B5] via-[#FFD84D] to-[#FF5B5B]"
        />
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 py-6 sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-center gap-2.5 text-xs font-bold tracking-[0.1em] uppercase">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#19C7B5]" />
            <span>CIVICLENS — SMART CIVIC ISSUE REPORTING</span>
          </div>
          <nav aria-label="Footer Navigation" className="flex flex-wrap items-center gap-5">
            <Link
              href="/about"
              className="cl-focusable text-xs font-bold tracking-[0.1em] text-[#F0EBFF] uppercase transition hover:text-[#FFD84D]"
            >
              About Us
            </Link>
            <Link
              href="/login"
              className="cl-focusable text-xs font-bold tracking-[0.1em] text-[#F0EBFF] uppercase transition hover:text-[#19C7B5]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="cl-focusable text-xs font-bold tracking-[0.1em] text-[#F0EBFF] uppercase transition hover:text-[#FF5B5B]"
            >
              Register
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
