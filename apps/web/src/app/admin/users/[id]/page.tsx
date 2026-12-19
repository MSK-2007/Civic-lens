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
      subtitle="Role governance, account status, department assignments, and activity history"
      badgeLabel="Administrator"
    >
      <div className="mb-6">
        <Link
          href="/admin/users"
          className="cl-focusable inline-flex min-h-10 items-center rounded-xl border border-[#E8EAF2] bg-white px-4 py-2 text-sm font-semibold text-[#20243A] transition-colors hover:bg-[#EEE9FF] hover:text-[#6C4CF1]"
        >
          ← Back to User Management
        </Link>
      </div>
      <AdminUserDetail userId={id} currentAdminId={session.user.id} />
    </CommandShell>
  );
}
