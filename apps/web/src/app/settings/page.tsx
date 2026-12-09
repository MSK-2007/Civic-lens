import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SectionHeader,
} from '@civiclens/design-system';
import { CitizenShell, CommandShell } from '@/components/PortalShells';
import { createPrivateRouteMetadata } from '@/lib/seo';
import { requireServerPageAccess } from '@/lib/server-auth';

export const metadata: Metadata = createPrivateRouteMetadata(
  'Account Settings',
  'Private CivicLens account and notification preferences.',
);

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const session = await requireServerPageAccess({ redirectTo: '/settings' });

  const content = (
    <div className="mx-auto max-w-4xl space-y-6">
      <SectionHeader
        number="01"
        title="Account & Security Settings"
        subtitle="Manage editable profile attributes and password recovery controls."
        action={<Badge variant="info">{session.user.role}</Badge>}
      />

      <Card pattern="grid">
        <CardHeader>
          <CardTitle>Authenticated Session Boundaries</CardTitle>
          <CardDescription>
            Role assignments and department memberships can only be modified by an administrator.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 bg-[#FFFFFF] text-sm">
          <div className="border-2 border-[#000000] bg-[#F2F2F2] p-4">
            <div className="swiss-label text-[#000000]/75">Signed-in Identity</div>
            <div className="mt-1 font-mono text-sm font-bold text-[#000000]">
              {session.user.email}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              href="/profile"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center justify-center border-2 border-[#000000] bg-[#000000] px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
            >
              Edit Profile Details →
            </Link>
            <Link
              href="/forgot-password"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center justify-center border-2 border-[#000000] bg-[#FFFFFF] px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
            >
              Reset Password via Email
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  if (session.user.role === 'citizen') {
    return (
      <CitizenShell title="Settings" subtitle="Account security and profile preferences">
        {content}
      </CitizenShell>
    );
  }

  return (
    <CommandShell
      title="Settings"
      subtitle="Account security and profile preferences"
      badgeLabel={session.user.role}
    >
      {content}
    </CommandShell>
  );
}
