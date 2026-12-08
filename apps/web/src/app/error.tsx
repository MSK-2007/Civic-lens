'use client';

import { useEffect } from 'react';
import { ErrorState } from '@civiclens/design-system';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled application error:', error.message);
  }, [error]);

  return (
    <main id="main-content" className="mx-auto max-w-2xl p-8">
      <ErrorState
        title="Application Error"
        message={error.message || 'An unexpected error occurred while rendering this view.'}
        onRetry={reset}
        retryLabel="Try again"
      />
    </main>
  );
}
