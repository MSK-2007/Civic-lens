import type { Department } from '@civiclens/types';
import { AppApiError } from '@civiclens/shared';
import { createAdminSupabaseClient } from '@civiclens/shared/supabase-server';
import { assertPermission, requireAuthenticatedUser, withApiHandler } from '@/lib/api-handler';

export const dynamic = 'force-dynamic';

export const GET = withApiHandler(async ({ request }) => {
  const { authContext } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'admin:departments_assign');

  const admin = createAdminSupabaseClient();

  const [{ data: depts, error: deptError }, { data: assignments, error: assignError }] =
    await Promise.all([
      admin
        .from('departments')
        .select(
          'id, category, slug, name, code, description, sla_target_hours, is_active, created_at, updated_at',
        )
        .order('name', { ascending: true }),
      admin
        .from('user_departments')
        .select('id, user_id, department_id, is_primary, is_active')
        .eq('is_active', true),
    ]);

  if (deptError || assignError) {
    throw new AppApiError('INTERNAL_ERROR', 'Failed to load departments and officer assignments.');
  }

  const userIds = [...new Set((assignments ?? []).map((a) => a.user_id))];
  const profileMap = new Map<string, { full_name: string; email: string; is_active: boolean }>();

  if (userIds.length > 0) {
    const { data: profiles } = await admin
      .from('profiles')
      .select('id, full_name, email, is_active')
      .in('id', userIds);

    for (const p of profiles ?? []) {
      profileMap.set(p.id, {
        full_name: p.full_name,
        email: p.email,
        is_active: p.is_active,
      });
    }
  }

  const departments = (depts ?? []).map((d) => {
    const department: Department = {
      id: d.id,
      category: d.category,
      slug: d.slug,
      name: d.name,
      code: d.code,
      description: d.description,
      slaTargetHours: d.sla_target_hours,
      isActive: d.is_active,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
    };

    const deptAssignments = (assignments ?? []).filter((a) => a.department_id === d.id);
    const officers = deptAssignments.map((a) => {
      const profile = profileMap.get(a.user_id);
      return {
        assignmentId: a.id,
        userId: a.user_id,
        fullName: profile?.full_name ?? 'Unknown Officer',
        email: profile?.email ?? '',
        isPrimary: a.is_primary,
        isUserActive: profile?.is_active ?? false,
      };
    });

    return {
      department,
      activeOfficerCount: officers.length,
      officers,
    };
  });

  return { data: { departments } };
});
