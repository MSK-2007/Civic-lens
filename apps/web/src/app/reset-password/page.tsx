import Link from 'next/link';
import { Header } from '@civiclens/design-system';
import { ResetPasswordForm } from '@/components/AuthForms';

export default function ResetPasswordPage() {
  return (
    <div data-theme="light" className="min-h-screen bg-[var(--cl-bg)] text-[var(--cl-text)]">
      <Header
        title="CivicLens Password Reset"
        subtitle="Set a new account password"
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
        <ResetPasswordForm />
      </main>
    </div>
  );
}
