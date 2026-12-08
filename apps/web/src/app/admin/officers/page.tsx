import { AdminOfficersView } from '@/components/AdminConsole';
import { CommandShell } from '@/components/PortalShells';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function AdminOfficersPage() {
  await requireServerPageAccess({
    allowedRoles: ['administrator'],
    redirectTo: '/admin/officers',
  });

  return (
    <CommandShell
      title="Department Officers"
      subtitle="Authorized department officer roster"
      badgeLabel="Administrator"
    >
      <AdminOfficersView />
    </CommandShell>
  );
}
