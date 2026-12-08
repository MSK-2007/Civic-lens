import Link from 'next/link';
import { Header } from '@civiclens/design-system';
import { ForgotPasswordForm } from '@/components/AuthForms';

export default function ForgotPasswordPage() {
  return (
    <div data-theme="light" className="min-h-screen bg-[var(--cl-bg)] text-[var(--cl-text)]">
      <Header
        title="CivicLens Password Recovery"
        subtitle="Request a password reset email"
        actions={
          <Link
            href="/login"
            className="text-sm font-medium text-[var(--cl-primary)] hover:underline"
          >
            Back to Sign In
          </Link>
        }
      />
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-12">
        <ForgotPasswordForm />
      </main>
    </div>
  );
}
