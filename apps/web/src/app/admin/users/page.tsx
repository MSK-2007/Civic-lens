import { AdminUsersList } from '@/components/AdminConsole';
import { CommandShell } from '@/components/PortalShells';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function AdminUsersPage() {
  await requireServerPageAccess({
    allowedRoles: ['administrator'],
    redirectTo: '/admin/users',
  });

  return (
    <CommandShell
      title="User Management"
      subtitle="Manage accounts and permissions."
      badgeLabel="Administrator"
    >
      <AdminUsersList />
    </CommandShell>
  );
}
