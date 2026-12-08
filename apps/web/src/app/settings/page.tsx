import Link from 'next/link';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@civiclens/design-system';
import { CitizenShell, CommandShell } from '@/components/PortalShells';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const session = await requireServerPageAccess({ redirectTo: '/settings' });

  const content = (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Account & Security Settings</CardTitle>
              <CardDescription>
                Manage your profile fields and password recovery options.
              </CardDescription>
            </div>
            <Badge variant="info">{session.user.role}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-[var(--cl-text-muted)]">
          <p>
            Authenticated as <strong className="text-[var(--cl-text)]">{session.user.email}</strong>
            . Authorization roles and department memberships can only be modified by an
            administrator.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/profile"
              className="inline-flex h-10 items-center rounded-md bg-[var(--cl-primary)] px-4 text-sm font-medium text-[var(--cl-primary-fg)]"
            >
              Edit Profile Details
            </Link>
            <Link
              href="/forgot-password"
              className="inline-flex h-10 items-center rounded-md border border-[var(--cl-border)] px-4 text-sm font-medium text-[var(--cl-text)]"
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
