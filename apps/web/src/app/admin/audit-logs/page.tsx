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
      title="Audit & Governance Logs"
      subtitle="Immutable trail of escalations, batch assignments, role updates, and access enforcement"
      badgeLabel="Administrator"
    >
      <AdminAuditLogsConsole />
    </CommandShell>
  );
}
