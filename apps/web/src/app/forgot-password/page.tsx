import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from '@civiclens/design-system';
import { ForgotPasswordForm } from '@/components/AuthForms';
import { createPrivateRouteMetadata } from '@/lib/seo';

export const metadata: Metadata = createPrivateRouteMetadata(
  'Password Recovery',
  'Request a CivicLens password recovery link.',
);

export default function ForgotPasswordPage() {
  return (
    <div data-theme="light" className="swiss-grid-pattern min-h-screen bg-[#FFFFFF] text-[#000000]">
      <Header
        numberTag="AUTH // 03"
        title="Password Recovery"
        subtitle="Dispatch a Time-Limited Recovery Link"
        actions={
          <Link
            href="/login"
            className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
          >
            Back to Sign In
          </Link>
        }
      />
      <main id="main-content" className="mx-auto max-w-5xl px-5 py-12 sm:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="border-4 border-[#000000] bg-[#F2F2F2] p-6 lg:col-span-5">
            <span className="border-2 border-[#000000] bg-[#FF3000] px-2 py-0.5 font-mono text-xs font-black uppercase">
              RECOVERY PROTOCOL
            </span>
            <h2 className="swiss-h2 mt-4">Credential Dispatch.</h2>
            <p className="mt-3 text-sm font-medium text-[#000000]/80">
              Enter your registered email address to request a time-limited Supabase password
              recovery token.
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
