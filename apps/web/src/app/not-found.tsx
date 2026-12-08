import Link from 'next/link';
import { EmptyState } from '@civiclens/design-system';

export default function NotFound() {
  return (
    <main id="main-content" className="swiss-grid-pattern mx-auto max-w-3xl px-6 py-16">
      <EmptyState
        title="404 — Route Not Found"
        description="The requested CivicLens page does not exist or requires another route path."
        action={
          <Link
            href="/"
            className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#000000] px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
          >
            Return to Portal Directory →
          </Link>
        }
      />
    </main>
  );
}
