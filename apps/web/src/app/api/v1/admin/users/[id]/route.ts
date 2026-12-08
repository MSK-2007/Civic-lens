import type { AdminAuditLog, User, UserSecurityEvent } from '@civiclens/types';
import { uuidSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import { createAdminSupabaseClient } from '@civiclens/shared/supabase-server';
import {
  assertPermission,
  loadUserDepartmentMemberships,
  requireAuthenticatedUser,
  withRouteApiHandler,
} from '@/lib/api-handler';

export const dynamic = 'force-dynamic';

export const GET = withRouteApiHandler(async ({ request, params }) => {
  const { authContext } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'admin:users_read');

  const userId = uuidSchema.parse(params.id);
  const admin = createAdminSupabaseClient();

  const { data: profile, error } = await admin
    .from('profiles')
    .select('id, email, full_name, phone, avatar_url, role, is_active, created_at, updated_at')
    .eq('id', userId)
    .single();

  if (error || !profile) {
    throw new AppApiError('NOT_FOUND', 'User profile not found.');
  }

  const departmentMemberships = await loadUserDepartmentMemberships(admin, userId, true);

  const [{ data: rawEvents }, { data: rawAudits }] = await Promise.all([
    admin
      .from('user_security_events')
      .select('id, user_id, event_type, provider, metadata, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(25),
    admin
      .from('admin_audit_logs')
      .select(
        'id, actor_id, actor_role, action, target_user_id, target_department_id, metadata, ip_address, user_agent, created_at',
      )
      .eq('target_user_id', userId)
      .order('created_at', { ascending: false })
      .limit(25),
  ]);

  const user: User = {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    phone: profile.phone,
    avatarUrl: profile.avatar_url,
    role: profile.role,
    isActive: profile.is_active,
    createdAt: profile.created_at,
    updatedAt: profile.updated_at,
  };

  const securityEvents: UserSecurityEvent[] = (rawEvents ?? []).map((e) => ({
    id: e.id,
    userId: e.user_id,
    eventType: e.event_type,
    provider: e.provider,
    metadata: (e.metadata as Record<string, unknown>) ?? {},
    createdAt: e.created_at,
  }));

  const auditLogs: AdminAuditLog[] = (rawAudits ?? []).map((a) => ({
    id: a.id,
    actorId: a.actor_id,
    actorRole: a.actor_role,
    action: a.action,
    targetUserId: a.target_user_id,
    targetDepartmentId: a.target_department_id,
    metadata: (a.metadata as Record<string, unknown>) ?? {},
    ipAddress: a.ip_address,
    userAgent: a.user_agent,
    createdAt: a.created_at,
  }));

  return {
    data: {
      user,
      departmentMemberships,
      securityEvents,
      auditLogs,
    },
  };
});
