import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPrivateRouteMetadata } from '@/lib/seo';

export const metadata: Metadata = createPrivateRouteMetadata(
  'Operations Command',
  'Restricted departmental operations dashboard for authorized CivicLens officers.',
);

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return children;
}
