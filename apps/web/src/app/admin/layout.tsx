import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPrivateRouteMetadata } from '@/lib/seo';

export const metadata: Metadata = createPrivateRouteMetadata(
  'Administrator Governance',
  'Restricted CivicLens administrator console for governance, users, departments, and AI telemetry.',
);

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
