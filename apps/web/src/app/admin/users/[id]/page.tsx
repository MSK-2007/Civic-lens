import Link from 'next/link';
import { AdminUserDetail } from '@/components/AdminConsole';
import { CommandShell } from '@/components/PortalShells';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireServerPageAccess({
    allowedRoles: ['administrator'],
    redirectTo: '/admin/users',
  });
  const { id } = await params;

  return (
    <CommandShell
      title="User Account Detail"
      subtitle="Role governance, suspension controls, department assignments, and audit trail"
      badgeLabel="Administrator"
    >
      <div className="mb-4">
        <Link
          href="/admin/users"
          className="text-sm font-medium text-[var(--cl-primary)] hover:underline"
        >
          ← Back to Users Directory
        </Link>
      </div>
      <AdminUserDetail userId={id} currentAdminId={session.user.id} />
    </CommandShell>
  );
}
