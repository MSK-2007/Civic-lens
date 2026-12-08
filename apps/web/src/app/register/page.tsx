import Link from 'next/link';
import { Header } from '@civiclens/design-system';
import { RegisterForm } from '@/components/AuthForms';

export default function RegisterPage() {
  return (
    <div data-theme="light" className="min-h-screen bg-[var(--cl-bg)] text-[var(--cl-text)]">
      <Header
        title="CivicLens Registration"
        subtitle="Create a citizen account"
        actions={
          <Link href="/" className="text-sm font-medium text-[var(--cl-primary)] hover:underline">
            Back to Home
          </Link>
        }
      />
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-12">
        <RegisterForm />
      </main>
    </div>
  );
}
