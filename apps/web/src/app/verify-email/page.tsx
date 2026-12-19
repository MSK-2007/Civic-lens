import type { Metadata } from 'next';
import Link from 'next/link';
import { VerifyEmailCard } from '@/components/AuthForms';
import { createPrivateRouteMetadata } from '@/lib/seo';

export const metadata: Metadata = createPrivateRouteMetadata(
  'Email Verification',
  'Confirm ownership of your CivicLens account email address.',
);

export default function VerifyEmailPage() {
  return (
    <div className="min-h-screen bg-[#F7F8FC] text-[#20243A]">
      <header className="border-b border-[#E8EAF2] bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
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
            Sign In
          </Link>
        </div>
      </header>
      <main id="main-content" className="mx-auto max-w-2xl px-5 py-12 sm:px-8">
        <VerifyEmailCard />
      </main>
    </div>
  );
}
