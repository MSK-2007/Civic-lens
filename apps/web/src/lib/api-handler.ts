import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { ZodError } from 'zod';
import type {
  ApiErrorDetail,
  Permission,
  User,
  UserDepartmentMembership,
  UserRole,
} from '@civiclens/types';
import { EnvValidationError } from '@civiclens/validation';
import {
  canAccessDepartmentDashboard,
  hasPermission,
  hasRequiredRole,
  type AuthContext,
} from '@civiclens/business-logic';
import {
  AppApiError,
  createErrorEnvelope,
  createSuccessEnvelope,
  errorCodeToHttpStatus,
  logApiEvent,
} from '@civiclens/shared';
import {
  createAdminSupabaseClient,
  createServerSupabaseClient,
  type Json,
  type ServerSupabaseClient,
} from '@civiclens/shared/supabase-server';

export { logApiEvent };

export interface ApiRequestContext {
  request: NextRequest;
  requestId: string;
}

export interface AuthenticatedRequestSession {
  user: User;
  authContext: AuthContext;
  departmentMemberships: UserDepartmentMembership[];
  supabase: ServerSupabaseClient;
}

export function withApiHandler<T>(
  handler: (ctx: ApiRequestContext) => Promise<{ data: T; status?: number }>,
) {
  const routeHandler = withRouteApiHandler<T, Record<string, string>>(({ request, requestId }) =>
    handler({ request, requestId }),
  );
  return (request: NextRequest): Promise<NextResponse> =>
    routeHandler(request, { params: Promise.resolve({}) });
}

export function withRouteApiHandler<T, P extends Record<string, string>>(
  handler: (ctx: ApiRequestContext & { params: P }) => Promise<{ data: T; status?: number }>,
) {
  return async (
    request: NextRequest,
    routeContext: { params: Promise<P> },
  ): Promise<NextResponse> => {
    const requestId = request.headers.get('x-request-id') || crypto.randomUUID();
    const startedAt = Date.now();
    const pathname = request.nextUrl.pathname;

    try {
      const params = await routeContext.params;
      const result = await handler({ request, requestId, params });
      const status = result.status ?? 200;

      logApiEvent('info', 'api.request.completed', {
        requestId,
        method: request.method,
        path: pathname,
        status,
        durationMs: Date.now() - startedAt,
      });

      return NextResponse.json(createSuccessEnvelope(result.data, requestId), {
        status,
        headers: { 'X-Request-Id': requestId },
      });
    } catch (error) {
      if (error instanceof AppApiError) {
        logApiEvent('warn', 'api.request.app_error', {
          requestId,
          method: request.method,
          path: pathname,
          code: error.code,
          status: error.statusCode,
          durationMs: Date.now() - startedAt,
        });

        return NextResponse.json(
          createErrorEnvelope(error.code, error.message, requestId, error.details),
          {
            status: error.statusCode,
            headers: { 'X-Request-Id': requestId },
          },
        );
      }

      if (error instanceof ZodError) {
        const details: ApiErrorDetail[] = error.issues.map((issue) => ({
          field: issue.path.join('.') || undefined,
          message: issue.message,
          code: issue.code,
        }));

        logApiEvent('warn', 'api.request.validation_error', {
          requestId,
          method: request.method,
          path: pathname,
          issueCount: details.length,
          durationMs: Date.now() - startedAt,
        });

        return NextResponse.json(
          createErrorEnvelope('VALIDATION_ERROR', 'Request validation failed.', requestId, details),
          {
            status: errorCodeToHttpStatus('VALIDATION_ERROR'),
            headers: { 'X-Request-Id': requestId },
          },
        );
      }

      if (error instanceof EnvValidationError) {
        logApiEvent('error', 'api.request.env_error', {
          requestId,
          method: request.method,
          path: pathname,
          issueKeys: error.issues.map((i) => i.key),
          durationMs: Date.now() - startedAt,
        });

        return NextResponse.json(
          createErrorEnvelope(
            'SERVICE_UNAVAILABLE',
            'Server environment is not fully configured.',
            requestId,
          ),
          {
            status: errorCodeToHttpStatus('SERVICE_UNAVAILABLE'),
            headers: { 'X-Request-Id': requestId },
          },
        );
      }

      logApiEvent('error', 'api.request.unhandled_error', {
        requestId,
        method: request.method,
        path: pathname,
        errorName: error instanceof Error ? error.name : 'UnknownError',
        durationMs: Date.now() - startedAt,
      });

      return NextResponse.json(
        createErrorEnvelope('INTERNAL_ERROR', 'An unexpected internal error occurred.', requestId),
        {
          status: 500,
          headers: { 'X-Request-Id': requestId },
        },
      );
    }
  };
}

export async function createRequestSupabaseClient(
  accessToken?: string,
): Promise<ServerSupabaseClient> {
  const cookieStore = await cookies();
  return createServerSupabaseClient({
    accessToken,
    cookies: {
      getAll() {
        return cookieStore.getAll().map((c) => ({ name: c.name, value: c.value }));
      },
      setAll(cookiesToSet) {
        for (const cookie of cookiesToSet) {
          try {
            cookieStore.set(cookie.name, cookie.value, cookie.options);
          } catch {
            // Read-only cookie store in Server Component renders
          }
        }
      },
    },
  });
}

export async function loadUserDepartmentMemberships(
  supabase: ServerSupabaseClient,
  userId: string,
  includeInactive = false,
): Promise<UserDepartmentMembership[]> {
  let query = supabase
    .from('user_departments')
    .select(
      'id, user_id, department_id, is_primary, is_active, assigned_by, created_at, updated_at',
    )
    .eq('user_id', userId);

  if (!includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data: memberships, error: membershipError } = await query;
  if (membershipError) {
    throw new AppApiError('INTERNAL_ERROR', 'Failed to resolve department memberships.');
  }

  if (!memberships || memberships.length === 0) {
    return [];
  }

  const deptIds = [...new Set(memberships.map((m) => m.department_id))];
  const { data: depts, error: deptError } = await supabase
    .from('departments')
    .select('id, name, code, slug')
    .in('id', deptIds);

  if (deptError) {
    throw new AppApiError('INTERNAL_ERROR', 'Failed to resolve department details.');
  }

  const deptMap = new Map((depts ?? []).map((d) => [d.id, d]));

  return memberships.map((m) => {
    const dept = deptMap.get(m.department_id);
    return {
      id: m.id,
      userId: m.user_id,
      departmentId: m.department_id,
      isPrimary: m.is_primary,
      isActive: m.is_active,
      assignedBy: m.assigned_by,
      createdAt: m.created_at,
      updatedAt: m.updated_at,
      departmentName: dept?.name ?? 'Unknown Department',
      departmentCode: dept?.code ?? 'UNKNOWN',
      departmentSlug: dept?.slug ?? 'unknown',
    };
  });
}

export async function requireAuthenticatedUser(
  request: NextRequest,
): Promise<AuthenticatedRequestSession> {
  const authHeader = request.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : undefined;

  const supabase = await createRequestSupabaseClient(bearerToken);

  const {
    data: { user: authUser },
    error: authError,
  } = bearerToken ? await supabase.auth.getUser(bearerToken) : await supabase.auth.getUser();

  if (authError || !authUser) {
    throw new AppApiError('UNAUTHORIZED', 'Authentication is required to access this resource.');
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, email, full_name, phone, avatar_url, role, is_active, created_at, updated_at')
    .eq('id', authUser.id)
    .single();

  if (profileError || !profile) {
    throw new AppApiError('UNAUTHORIZED', 'Authenticated user profile could not be verified.');
  }

  if (!profile.is_active) {
    throw new AppApiError(
      'FORBIDDEN',
      'Your account has been suspended. Contact an administrator for assistance.',
    );
  }

  const departmentMemberships = await loadUserDepartmentMemberships(supabase, profile.id, false);
  const departmentIds = departmentMemberships.map((m) => m.departmentId);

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

  const authContext: AuthContext = {
    userId: user.id,
    role: user.role,
    departmentIds,
    isActive: user.isActive,
  };

  return { user, authContext, departmentMemberships, supabase };
}

export function assertAuthorizedRole(
  authContext: AuthContext,
  allowedRoles: readonly UserRole[],
): void {
  if (!hasRequiredRole(authContext, allowedRoles)) {
    throw new AppApiError('FORBIDDEN', 'Insufficient role permissions for this operation.');
  }
}

export function assertPermission(authContext: AuthContext, permission: Permission): void {
  if (!hasPermission(authContext, permission)) {
    throw new AppApiError('FORBIDDEN', `Missing required permission: ${permission}`);
  }
}

export function assertDepartmentAccess(authContext: AuthContext, departmentId: string): void {
  if (!canAccessDepartmentDashboard(authContext, departmentId)) {
    throw new AppApiError('FORBIDDEN', 'Not authorized to access this department resource.');
  }
}

export async function recordUserSecurityEvent(params: {
  userId: string;
  eventType: string;
  provider?: string | null;
  metadata?: Record<string, Json>;
}): Promise<void> {
  try {
    const admin = createAdminSupabaseClient();
    await admin.from('user_security_events').insert({
      user_id: params.userId,
      event_type: params.eventType,
      provider: params.provider ?? null,
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    logApiEvent('warn', 'security_event.record_failed', {
      userId: params.userId,
      eventType: params.eventType,
      errorMessage: err instanceof Error ? err.message : 'Unknown',
    });
  }
}

export async function recordAdminAuditLog(params: {
  actorId: string;
  actorRole: UserRole;
  action: string;
  targetUserId?: string | null;
  targetDepartmentId?: string | null;
  metadata?: Record<string, Json>;
  request?: NextRequest;
}): Promise<void> {
  const admin = createAdminSupabaseClient();
  const ipAddress =
    params.request?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    params.request?.headers.get('x-real-ip') ||
    null;
  const userAgent = params.request?.headers.get('user-agent') || null;

  const { error } = await admin.from('admin_audit_logs').insert({
    actor_id: params.actorId,
    actor_role: params.actorRole,
    action: params.action,
    target_user_id: params.targetUserId ?? null,
    target_department_id: params.targetDepartmentId ?? null,
    metadata: params.metadata ?? {},
    ip_address: ipAddress,
    user_agent: userAgent,
  });

  if (error) {
    throw new AppApiError('INTERNAL_ERROR', `Failed to record audit log: ${error.message}`);
  }
}
