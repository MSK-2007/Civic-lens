import { Suspense } from 'react';
import Link from 'next/link';
import { Header, LoadingState } from '@civiclens/design-system';
import { LoginForm } from '@/components/AuthForms';

export default function LoginPage() {
  return (
    <div data-theme="light" className="min-h-screen bg-[var(--cl-bg)] text-[var(--cl-text)]">
      <Header
        title="CivicLens Authentication"
        subtitle="Supabase Auth session sign-in"
        actions={
          <Link href="/" className="text-sm font-medium text-[var(--cl-primary)] hover:underline">
            Back to Home
          </Link>
        }
      />
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-12">
        <Suspense fallback={<LoadingState label="Preparing sign-in form..." />}>
          <LoginForm />
        </Suspense>
      </main>
    </div>
  );
}
