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
      <div className="mb-6">
        <Link
          href="/admin/users"
          className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.12em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
        >
          ← Back to Users Directory
        </Link>
      </div>
      <AdminUserDetail userId={id} currentAdminId={session.user.id} />
    </CommandShell>
  );
}
