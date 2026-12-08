import type {
  AdminUserSummary,
  PaginatedResult,
  User,
  UserDepartmentMembership,
} from '@civiclens/types';
import { adminUsersQuerySchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import { createAdminSupabaseClient } from '@civiclens/shared/supabase-server';
import { assertPermission, requireAuthenticatedUser, withApiHandler } from '@/lib/api-handler';

export const dynamic = 'force-dynamic';

export const GET = withApiHandler(
  async ({ request }): Promise<{ data: PaginatedResult<AdminUserSummary> }> => {
    const { authContext } = await requireAuthenticatedUser(request);
    assertPermission(authContext, 'admin:users_read');

    const sp = request.nextUrl.searchParams;
    const queryParams = adminUsersQuerySchema.parse({
      search: sp.get('search') ?? undefined,
      role: sp.get('role') ?? undefined,
      status: sp.get('status') ?? undefined,
      page: sp.get('page') ?? undefined,
      pageSize: sp.get('pageSize') ?? undefined,
    });

    const admin = createAdminSupabaseClient();

    let dbQuery = admin
      .from('profiles')
      .select('id, email, full_name, phone, avatar_url, role, is_active, created_at, updated_at', {
        count: 'exact',
      })
      .order('created_at', { ascending: false });

    if (queryParams.role !== 'all') {
      dbQuery = dbQuery.eq('role', queryParams.role);
    }

    if (queryParams.status === 'active') {
      dbQuery = dbQuery.eq('is_active', true);
    } else if (queryParams.status === 'suspended') {
      dbQuery = dbQuery.eq('is_active', false);
    }

    if (queryParams.search) {
      const escaped = queryParams.search.replace(/[%_]/g, '\\$&');
      dbQuery = dbQuery.or(`full_name.ilike.%${escaped}%,email.ilike.%${escaped}%`);
    }

    const from = (queryParams.page - 1) * queryParams.pageSize;
    const to = from + queryParams.pageSize - 1;
    dbQuery = dbQuery.range(from, to);

    const { data: profiles, count, error } = await dbQuery;
    if (error) {
      throw new AppApiError('INTERNAL_ERROR', `Failed to list users: ${error.message}`);
    }

    const userIds = (profiles ?? []).map((p) => p.id);
    const membershipsByUser = new Map<string, UserDepartmentMembership[]>();

    if (userIds.length > 0) {
      const { data: rawMemberships } = await admin
        .from('user_departments')
        .select(
          'id, user_id, department_id, is_primary, is_active, assigned_by, created_at, updated_at',
        )
        .in('user_id', userIds)
        .eq('is_active', true);

      const { data: depts } = await admin.from('departments').select('id, name, code, slug');
      const deptMap = new Map((depts ?? []).map((d) => [d.id, d]));

      for (const row of rawMemberships ?? []) {
        const dept = deptMap.get(row.department_id);
        const list = membershipsByUser.get(row.user_id) ?? [];
        list.push({
          id: row.id,
          userId: row.user_id,
          departmentId: row.department_id,
          isPrimary: row.is_primary,
          isActive: row.is_active,
          assignedBy: row.assigned_by,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          departmentName: dept?.name ?? 'Unknown',
          departmentCode: dept?.code ?? 'UNKNOWN',
          departmentSlug: dept?.slug ?? 'unknown',
        });
        membershipsByUser.set(row.user_id, list);
      }
    }

    const items: AdminUserSummary[] = (profiles ?? []).map((p) => {
      const user: User = {
        id: p.id,
        email: p.email,
        fullName: p.full_name,
        phone: p.phone,
        avatarUrl: p.avatar_url,
        role: p.role,
        isActive: p.is_active,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      };
      return {
        user,
        departmentMemberships: membershipsByUser.get(p.id) ?? [],
      };
    });

    const total = count ?? items.length;
    const totalPages = Math.max(1, Math.ceil(total / queryParams.pageSize));

    return {
      data: {
        items,
        page: queryParams.page,
        pageSize: queryParams.pageSize,
        total,
        totalPages,
      },
    };
  },
);
