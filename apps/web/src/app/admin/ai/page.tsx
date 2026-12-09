import { CommandShell } from '@/components/PortalShells';
import { AdminAiConsole } from '@/components/AdminAiConsole';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function AdminAiGovernancePage() {
  await requireServerPageAccess({
    allowedRoles: ['administrator'],
    redirectTo: '/admin/ai',
  });

  return (
    <CommandShell
      title="AI Intelligence Governance"
      subtitle="Gemini classification telemetry, pgvector embeddings, duplicate reviews, and human oversight"
      badgeLabel="Administrator"
    >
      <AdminAiConsole />
    </CommandShell>
  );
}
