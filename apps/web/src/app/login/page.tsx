import type { Metadata } from 'next';
import Link from 'next/link';
import { LoginForm } from '@/components/AuthForms';
import { createPrivateRouteMetadata } from '@/lib/seo';

export const metadata: Metadata = createPrivateRouteMetadata(
  'Sign In',
  'Sign in to your CivicLens citizen, officer, or administrator portal.',
);

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const nextPath = typeof params.next === 'string' ? params.next : undefined;
  const initialError =
    typeof params.error === 'string'
      ? params.error === 'account_inactive'
        ? 'This CivicLens account is inactive or suspended. Please contact an administrator.'
        : params.error
      : null;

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
          <div className="flex items-center gap-2.5">
            <Link
              href="/register"
              className="cl-focusable inline-flex min-h-10 items-center rounded-xl bg-[#EEE9FF] px-4 py-2 text-sm font-semibold text-[#6C4CF1] transition-colors hover:bg-[#E2D9FF]"
            >
              Create Account
            </Link>
            <Link
              href="/"
              className="cl-focusable inline-flex min-h-10 items-center rounded-xl border border-[#E8EAF2] bg-white px-4 py-2 text-sm font-semibold text-[#20243A] transition-colors hover:bg-[#F7F8FC]"
            >
              Home
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <aside className="flex flex-col justify-between gap-6 rounded-2xl bg-gradient-to-br from-[#6C4CF1] to-[#3985F7] p-8 text-white shadow-sm lg:col-span-5">
            <div>
              <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                Secure Portal Access
              </span>
              <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">
                Welcome back to CivicLens
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-white/85">
                Sign in to report civic issues, track resolution progress, or manage your
                department&apos;s complaint queue. You&apos;ll be routed automatically to your
                workspace.
              </p>
            </div>
            <div className="space-y-2.5 rounded-xl bg-white/10 p-4 text-xs text-white/90">
              <div className="flex items-center justify-between">
                <span className="text-white/75">Citizens</span>
                <span className="font-semibold">Report & track issues</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/75">Officers</span>
                <span className="font-semibold">Department resolution queue</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/75">Administrators</span>
                <span className="font-semibold">Platform & user governance</span>
              </div>
            </div>
          </aside>

          <div className="lg:col-span-7">
            <LoginForm nextPath={nextPath} initialError={initialError} />
          </div>
        </div>
      </main>
    </div>
  );
}
