import type { Metadata } from 'next';
import type { UserSecurityEvent } from '@civiclens/types';
import { CitizenShell, CommandShell } from '@/components/PortalShells';
import { ProfileManager } from '@/components/ProfileManager';
import { createRequestSupabaseClient } from '@/lib/api-handler';
import { createPrivateRouteMetadata } from '@/lib/seo';
import { requireServerPageAccess } from '@/lib/server-auth';

export const metadata: Metadata = createPrivateRouteMetadata(
  'User Profile',
  'Private CivicLens account profile and security events.',
);

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const session = await requireServerPageAccess({ redirectTo: '/profile' });
  const supabase = await createRequestSupabaseClient();

  const { data: rawEvents } = await supabase
    .from('user_security_events')
    .select('id, user_id, event_type, provider, metadata, created_at')
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: false })
    .limit(15);

  const securityEvents: UserSecurityEvent[] = (rawEvents ?? []).map((ev) => ({
    id: ev.id,
    userId: ev.user_id,
    eventType: ev.event_type,
    provider: ev.provider,
    metadata: (ev.metadata as Record<string, unknown>) ?? {},
    createdAt: ev.created_at,
  }));

  const content = (
    <ProfileManager
      initialUser={session.user}
      departmentMemberships={session.departmentMemberships}
      securityEvents={securityEvents}
    />
  );

  if (session.user.role === 'citizen') {
    return (
      <CitizenShell title="My Profile" subtitle="Manage your citizen profile and security history">
        {content}
      </CitizenShell>
    );
  }

  return (
    <CommandShell
      title="My Profile"
      subtitle="Authorized staff profile and department membership overview"
      badgeLabel={session.user.role}
    >
      {content}
    </CommandShell>
  );
}
