import { LoadingState } from '@civiclens/design-system';

export default function RootLoading() {
  return (
    <main id="main-content" className="mx-auto max-w-4xl p-6">
      <LoadingState label="Loading CivicLens..." description="Preparing workspace foundation." />
    </main>
  );
}
