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
    <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#000000]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Mobile Navigation (< md) */}
      <div className="md:hidden">
        <StaggeredMenu
          position="right"
          colors={['#000000', '#FF3000']}
          accentColor="#FF3000"
          brandTag="CL"
          brandTitle="CIVICLENS"
          menuButtonColor="#FFFFFF"
          openMenuButtonColor="#000000"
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
      <header className="hidden border-b-2 border-[#000000] bg-[#FFFFFF] md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4 sm:px-8">
          <Link href="/" className="cl-focusable flex items-center gap-3">
            <span className="border-2 border-[#000000] bg-[#FF3000] px-2 py-0.5 font-mono text-xs font-black tracking-[0.14em] text-[#000000] uppercase">
              CL
            </span>
            <span className="text-lg font-black tracking-tight uppercase">CIVICLENS</span>
          </Link>

          <nav aria-label="Primary Navigation" className="flex items-center gap-3">
            <Link
              href="/about"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-transparent px-3 py-2 text-xs font-bold tracking-[0.12em] text-[#000000] uppercase hover:border-[#000000] hover:bg-[#F2F2F2]"
            >
              About Us
            </Link>
            <Link
              href="/login"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.12em] text-[#000000] uppercase hover:bg-[#F2F2F2]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#000000] px-4 py-2 text-xs font-bold tracking-[0.12em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
            >
              Register
            </Link>
          </nav>
        </div>
      </header>

      {/* Single Hero Section */}
      <main
        id="main-content"
        className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-16 sm:px-8 lg:py-24"
      >
        <section aria-labelledby="hero-headline" className="w-full max-w-3xl space-y-8">
          <h1
            id="hero-headline"
            className="text-4xl leading-[0.98] font-black tracking-tight text-[#000000] uppercase sm:text-6xl lg:text-7xl"
          >
            REPORT CIVIC PROBLEMS. GET THEM RESOLVED.
          </h1>

          <p className="max-w-xl text-base font-medium leading-relaxed text-[#000000]/80 sm:text-xl">
            Report problems in your city and track their progress in one place.
          </p>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
            <Link
              href="/citizen/complaints/new"
              className="cl-focusable cl-mechanical inline-flex min-h-12 items-center justify-center border-2 border-[#000000] bg-[#FF3000] px-7 py-3.5 text-xs font-black tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
            >
              REPORT AN ISSUE
            </Link>
            <Link
              href="/login"
              className="cl-focusable cl-mechanical inline-flex min-h-12 items-center justify-center border-2 border-[#000000] bg-[#FFFFFF] px-7 py-3.5 text-xs font-black tracking-[0.14em] text-[#000000] uppercase hover:bg-[#F2F2F2]"
            >
              SIGN IN
            </Link>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t-2 border-[#000000] bg-[#F2F2F2] text-[#000000]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 py-6 sm:flex-row sm:items-center sm:px-8">
          <div className="text-xs font-bold tracking-[0.1em] uppercase">
            CIVICLENS — SMART CIVIC ISSUE REPORTING
          </div>
          <nav aria-label="Footer Navigation" className="flex flex-wrap items-center gap-5">
            <Link
              href="/about"
              className="cl-focusable text-xs font-bold tracking-[0.1em] uppercase hover:text-[#FF3000]"
            >
              About Us
            </Link>
            <Link
              href="/login"
              className="cl-focusable text-xs font-bold tracking-[0.1em] uppercase hover:text-[#FF3000]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="cl-focusable text-xs font-bold tracking-[0.1em] uppercase hover:text-[#FF3000]"
            >
              Register
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
