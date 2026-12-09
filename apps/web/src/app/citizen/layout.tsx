import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { createPrivateRouteMetadata } from '@/lib/seo';

export const metadata: Metadata = createPrivateRouteMetadata(
  'Citizen Portal',
  'Private CivicLens citizen portal for submitting and tracking personal civic complaints.',
);

export default function CitizenLayout({ children }: { children: ReactNode }) {
  return children;
}
