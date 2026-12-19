import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { Header, LoadingState } from '@civiclens/design-system';
import { LoginForm } from '@/components/AuthForms';
import { createPrivateRouteMetadata } from '@/lib/seo';

export const metadata: Metadata = createPrivateRouteMetadata(
  'Sign In',
  'Sign in to your CivicLens account.',
);

export default function LoginPage() {
  return (
    <div data-theme="light" className="swiss-grid-pattern min-h-screen bg-[#FFFFFF] text-[#000000]">
      <Header
        numberTag="SIGN IN"
        title="CivicLens"
        subtitle="Report civic issues and track their resolution"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/about"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#F2F2F2]"
            >
              About Us
            </Link>
            <Link
              href="/register"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
            >
              Create Account
            </Link>
            <Link
              href="/"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#F2F2F2] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#FF3000]"
            >
              Home →
            </Link>
          </div>
        }
      />
      <main id="main-content" className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <aside className="flex flex-col justify-between gap-6 border-4 border-[#000000] bg-[#000000] p-6 text-[#FFFFFF] lg:col-span-5">
            <div>
              <div className="inline-block border-2 border-[#FF3000] bg-[#FF3000] px-2.5 py-1 font-mono text-xs font-black tracking-[0.16em] text-[#000000] uppercase">
                ACCOUNT ACCESS
              </div>
              <h2 className="mt-6 text-3xl leading-[0.98] font-black tracking-tight text-[#FFFFFF] uppercase sm:text-4xl">
                Sign In to Your Portal.
              </h2>
              <p className="mt-4 text-sm font-normal leading-relaxed text-[#FFFFFF]/80">
                Sign in to submit complaints, upload supporting photos, and follow status updates.
              </p>
            </div>
            <div className="space-y-2 border-t-2 border-[#FFFFFF]/25 pt-4 font-mono text-xs uppercase">
              <div>Citizens — /citizen</div>
              <div>Departments — /dashboard</div>
              <div>Admins — /admin</div>
            </div>
          </aside>

          <div className="lg:col-span-7">
            <Suspense fallback={<LoadingState label="Preparing sign-in form..." />}>
              <LoginForm />
            </Suspense>
          </div>
        </div>
      </main>
    </div>
  );
}
