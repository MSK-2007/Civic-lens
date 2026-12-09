import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from '@civiclens/design-system';
import { ResetPasswordForm } from '@/components/AuthForms';
import { createPrivateRouteMetadata } from '@/lib/seo';

export const metadata: Metadata = createPrivateRouteMetadata(
  'Reset Password',
  'Set a new password for your CivicLens account.',
);

export default function ResetPasswordPage() {
  return (
    <div data-theme="light" className="swiss-grid-pattern min-h-screen bg-[#FFFFFF] text-[#000000]">
      <Header
        numberTag="AUTH // 04"
        title="Password Reset"
        subtitle="Establish a New Account Password"
        actions={
          <Link
            href="/login"
            className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
          >
            Sign In
          </Link>
        }
      />
      <main id="main-content" className="mx-auto max-w-4xl px-5 py-12 sm:px-8">
        <ResetPasswordForm />
      </main>
    </div>
  );
}
