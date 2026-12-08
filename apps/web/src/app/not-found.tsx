import Link from 'next/link';
import { EmptyState } from '@civiclens/design-system';

export default function NotFound() {
  return (
    <main id="main-content" className="mx-auto max-w-2xl p-8">
      <EmptyState
        title="Route Not Found"
        description="The requested CivicLens page does not exist or has not been provisioned in Phase 01."
        action={
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-md bg-[var(--cl-primary)] px-4 text-sm font-medium text-[var(--cl-primary-fg)]"
          >
            Return to Home
          </Link>
        }
      />
    </main>
  );
}
