import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from '@civiclens/design-system';
import { RegisterForm } from '@/components/AuthForms';
import { createPrivateRouteMetadata } from '@/lib/seo';

export const metadata: Metadata = createPrivateRouteMetadata(
  'Create Account',
  'Register a verified CivicLens citizen account.',
);

export default function RegisterPage() {
  return (
    <div data-theme="light" className="swiss-dots min-h-screen bg-[#FFFFFF] text-[#000000]">
      <Header
        numberTag="AUTH // 02"
        title="Citizen Registration"
        subtitle="Provision a Verified Citizen Account"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/login"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#000000] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
            >
              Sign In
            </Link>
            <Link
              href="/"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#F2F2F2] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#FF3000]"
            >
              Directory →
            </Link>
          </div>
        }
      />
      <main id="main-content" className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <aside className="flex flex-col justify-between gap-6 border-4 border-[#000000] bg-[#F2F2F2] p-6 text-[#000000] lg:col-span-5">
            <div>
              <div className="inline-block border-2 border-[#000000] bg-[#FF3000] px-2.5 py-1 font-mono text-xs font-black tracking-[0.16em] text-[#000000] uppercase">
                INTAKE // PUBLIC CITIZEN
              </div>
              <h2 className="mt-6 text-3xl leading-[0.98] font-black tracking-tight text-[#000000] uppercase sm:text-4xl">
                Citizen Identity Intake.
              </h2>
              <p className="mt-4 text-sm font-medium leading-relaxed text-[#000000]/80">
                Public registration strictly creates an unprivileged{' '}
                <code className="font-mono font-bold">citizen</code> profile via immutable database
                triggers. Department officer assignments and administrative privileges are granted
                separately through governance audit workflows.
              </p>
            </div>
            <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4 font-mono text-xs uppercase">
              REQUIREMENTS: EMAIL VERIFICATION REQUIRED BEFORE ISSUE SUBMISSION.
            </div>
          </aside>

          <div className="lg:col-span-7">
            <RegisterForm />
          </div>
        </div>
      </main>
    </div>
  );
}
