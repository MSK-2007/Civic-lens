import Link from 'next/link';
import { Header } from '@civiclens/design-system';
import { VerifyEmailCard } from '@/components/AuthForms';

export default function VerifyEmailPage() {
  return (
    <div data-theme="light" className="min-h-screen bg-[var(--cl-bg)] text-[var(--cl-text)]">
      <Header
        title="CivicLens Email Verification"
        subtitle="Confirm your email address"
        actions={
          <Link
            href="/login"
            className="text-sm font-medium text-[var(--cl-primary)] hover:underline"
          >
            Sign In
          </Link>
        }
      />
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-12">
        <VerifyEmailCard />
      </main>
    </div>
  );
}
