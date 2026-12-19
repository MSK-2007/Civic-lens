import { CommandShell } from '@/components/PortalShells';
import { AdminAuditLogsConsole } from '@/components/AdminAuditLogsConsole';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function AdminAuditLogsPage() {
  await requireServerPageAccess({
    allowedRoles: ['administrator'],
    redirectTo: '/admin/audit-logs',
  });

  return (
    <CommandShell
      title="Security Activity"
      subtitle="Track complaint escalations, officer assignments, and account permission changes."
      badgeLabel="Administrator"
    >
      <AdminAuditLogsConsole />
    </CommandShell>
  );
}
