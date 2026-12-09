import { adminAuditLogsQuerySchema } from '@civiclens/validation';
import type { AdminAuditLog, PaginatedResult } from '@civiclens/types';
import { AppApiError } from '@civiclens/shared';
import { createAdminSupabaseClient } from '@civiclens/shared/supabase-server';
import { assertPermission, requireAuthenticatedUser, withApiHandler } from '@/lib/api-handler';

export const dynamic = 'force-dynamic';

export const GET = withApiHandler(
  async ({ request }): Promise<{ data: PaginatedResult<AdminAuditLog> }> => {
    const { authContext } = await requireAuthenticatedUser(request);
    assertPermission(authContext, 'admin:audit_read');

    const sp = request.nextUrl.searchParams;
    const { action, actorId, page, pageSize } = adminAuditLogsQuerySchema.parse({
      action: sp.get('action') ?? undefined,
      actorId: sp.get('actorId') ?? undefined,
      page: sp.get('page') ?? undefined,
      pageSize: sp.get('pageSize') ?? undefined,
    });

    const admin = createAdminSupabaseClient();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = admin
      .from('admin_audit_logs')
      .select(
        'id, actor_id, actor_role, action, target_user_id, target_department_id, metadata, ip_address, user_agent, created_at',
        { count: 'exact' },
      );

    if (action) {
      query = query.ilike('action', `%${action.replace(/[,%*()]/g, '')}%`);
    }
    if (actorId) {
      query = query.eq('actor_id', actorId);
    }

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw new AppApiError('INTERNAL_ERROR', `Failed to load audit logs: ${error.message}`);
    }

    const items: AdminAuditLog[] = (data ?? []).map((row) => ({
      id: row.id,
      actorId: row.actor_id,
      actorRole: row.actor_role,
      action: row.action,
      targetUserId: row.target_user_id,
      targetDepartmentId: row.target_department_id,
      metadata: (row.metadata as Record<string, unknown>) ?? {},
      ipAddress: row.ip_address,
      userAgent: row.user_agent,
      createdAt: row.created_at,
    }));

    const total = count ?? items.length;
    return {
      data: {
        items,
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  },
);
