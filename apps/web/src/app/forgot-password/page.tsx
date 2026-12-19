import type { Metadata } from 'next';
import Link from 'next/link';
import { ForgotPasswordForm } from '@/components/AuthForms';
import { createPrivateRouteMetadata } from '@/lib/seo';

export const metadata: Metadata = createPrivateRouteMetadata(
  'Password Recovery',
  'Request a CivicLens password recovery link.',
);

export default function ForgotPasswordPage() {
  return (
    <div className="min-h-screen bg-[#F7F8FC] text-[#20243A]">
      <header className="border-b border-[#E8EAF2] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#6C4CF1] to-[#3985F7] text-sm font-bold text-white shadow-xs">
              C
            </span>
            <span className="text-lg font-bold tracking-tight text-[#20243A]">CivicLens</span>
          </Link>
          <Link
            href="/login"
            className="cl-focusable inline-flex min-h-10 items-center rounded-xl border border-[#E8EAF2] bg-white px-4 py-2 text-sm font-semibold text-[#20243A] transition-colors hover:bg-[#F7F8FC]"
          >
            Back to Sign In
          </Link>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-5xl px-5 py-12 sm:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#E8EAF2] bg-white p-7 shadow-xs lg:col-span-5">
            <span className="inline-flex items-center rounded-full bg-[#EEE9FF] px-3 py-1 text-xs font-semibold text-[#6C4CF1]">
              Password Recovery
            </span>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#20243A]">
              Reset your password
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#73788C]">
              Enter your registered email address and we&apos;ll send you a secure, time-limited
              link to choose a new password.
            </p>
          </div>
          <div className="lg:col-span-7">
            <ForgotPasswordForm />
          </div>
        </div>
      </main>
    </div>
  );
}
