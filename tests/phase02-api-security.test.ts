import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => {
  const mockCookiesGetAll = vi.fn(() => []);
  const mockCookiesSet = vi.fn();
  const mockAuthGetUser = vi.fn();
  const mockAuthExchangeCode = vi.fn();
  const mockAuthVerifyOtp = vi.fn();
  const mockAuthSignOut = vi.fn();
  const mockProfileSingle = vi.fn();
  const mockMembershipsEqActive = vi.fn();
  const mockDepartmentsIn = vi.fn();
  const mockAdminInsert = vi.fn();
  const mockAdminProfileSingle = vi.fn();
  const mockAdminUpsertSingle = vi.fn();
  const mockAdminDeptSingle = vi.fn();
  const mockAdminUsersRange = vi.fn(async () => ({ data: [], count: 0, error: null }));

  const mockServerSupabase = {
    auth: {
      getUser: mockAuthGetUser,
      exchangeCodeForSession: mockAuthExchangeCode,
      verifyOtp: mockAuthVerifyOtp,
      signOut: mockAuthSignOut,
    },
    from: vi.fn((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: mockProfileSingle,
            }),
          }),
          update: () => ({
            eq: () => ({
              select: () => ({
                single: mockProfileSingle,
              }),
            }),
          }),
        };
      }
      if (table === 'user_departments') {
        return {
          select: () => ({
            eq: () => ({
              eq: mockMembershipsEqActive,
            }),
          }),
        };
      }
      if (table === 'departments') {
        return {
          select: () => ({
            in: mockDepartmentsIn,
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            order: () => ({
              limit: vi.fn(async () => ({ data: [], error: null })),
            }),
          }),
        }),
      };
    }),
  };

  const mockAdminSupabase = {
    from: vi.fn((table: string) => {
      if (table === 'profiles') {
        const selectBuilder = {
          eq: () => ({
            single: mockAdminProfileSingle,
          }),
          order: () => ({
            range: mockAdminUsersRange,
          }),
        };
        return {
          select: () => selectBuilder,
          update: () => ({
            eq: () => ({
              select: () => ({
                single: mockAdminProfileSingle,
              }),
            }),
          }),
        };
      }
      if (table === 'departments') {
        return {
          select: () => ({
            eq: () => ({
              single: mockAdminDeptSingle,
            }),
          }),
        };
      }
      if (table === 'user_departments') {
        return {
          update: () => ({
            eq: () => ({
              eq: vi.fn(async () => ({ error: null })),
            }),
          }),
          upsert: () => ({
            select: () => ({
              single: mockAdminUpsertSingle,
            }),
          }),
        };
      }
      return {
        insert: mockAdminInsert,
      };
    }),
  };

  return {
    mockCookiesGetAll,
    mockCookiesSet,
    mockAuthGetUser,
    mockAuthExchangeCode,
    mockAuthVerifyOtp,
    mockAuthSignOut,
    mockProfileSingle,
    mockMembershipsEqActive,
    mockDepartmentsIn,
    mockAdminInsert,
    mockAdminProfileSingle,
    mockAdminUpsertSingle,
    mockAdminDeptSingle,
    mockAdminUsersRange,
    mockServerSupabase,
    mockAdminSupabase,
    mockCreateServerSupabaseClient: vi.fn(() => mocks.mockServerSupabase),
  };
});

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    getAll: mocks.mockCookiesGetAll,
    set: mocks.mockCookiesSet,
  })),
}));

vi.mock('@civiclens/shared/supabase-server', async () => {
  const actual = await vi.importActual<typeof import('@civiclens/shared/supabase-server')>(
    '@civiclens/shared/supabase-server',
  );
  return {
    ...actual,
    createServerSupabaseClient: mocks.mockCreateServerSupabaseClient,
    createAdminSupabaseClient: vi.fn(() => mocks.mockAdminSupabase),
  };
});

import { GET as getAuthMe } from '@/app/api/v1/auth/me/route';
import { PATCH as patchProfile } from '@/app/api/v1/profile/route';
import { GET as getAdminUsers } from '@/app/api/v1/admin/users/route';
import { PATCH as patchUserRole } from '@/app/api/v1/admin/users/[id]/role/route';
import { POST as postAssignDepartment } from '@/app/api/v1/admin/officers/assignments/route';
import { GET as getAuthCallback } from '@/app/auth/callback/route';

describe('Phase 02 API Route Authorization, Profile & OAuth Callback Tests', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated requests to protected APIs with 401 UNAUTHORIZED', async () => {
    mocks.mockAuthGetUser.mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'No session' },
    });
    const meRes = await getAuthMe(new NextRequest('http://localhost:3000/api/v1/auth/me'));
    expect(meRes.status).toBe(401);

    mocks.mockAuthGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const adminRes = await getAdminUsers(
      new NextRequest('http://localhost:3000/api/v1/admin/users'),
    );
    expect(adminRes.status).toBe(401);
  });

  it('rejects suspended accounts with 403 FORBIDDEN even with valid JWT', async () => {
    mocks.mockAuthGetUser.mockResolvedValueOnce({
      data: { user: { id: '11111111-1111-4111-8111-111111111111' } },
      error: null,
    });
    mocks.mockProfileSingle.mockResolvedValueOnce({
      data: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'suspended@example.org',
        full_name: 'Suspended User',
        phone: null,
        avatar_url: null,
        role: 'citizen',
        is_active: false,
        created_at: '2026-12-08T10:00:00Z',
        updated_at: '2026-12-08T10:00:00Z',
      },
      error: null,
    });

    const res = await getAuthMe(new NextRequest('http://localhost:3000/api/v1/auth/me'));
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('blocks citizens and department officers from admin endpoints and role escalation on profile PATCH', async () => {
    const citizenProfile = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'citizen@example.org',
      full_name: 'Citizen User',
      phone: null,
      avatar_url: null,
      role: 'citizen',
      is_active: true,
      created_at: '2026-12-08T10:00:00Z',
      updated_at: '2026-12-08T10:00:00Z',
    };

    mocks.mockAuthGetUser.mockResolvedValue({
      data: { user: { id: citizenProfile.id } },
      error: null,
    });
    mocks.mockProfileSingle.mockResolvedValue({ data: citizenProfile, error: null });
    mocks.mockMembershipsEqActive.mockResolvedValue({ data: [], error: null });

    const usersRes = await getAdminUsers(
      new NextRequest('http://localhost:3000/api/v1/admin/users'),
    );
    expect(usersRes.status).toBe(403);

    const roleRes = await patchUserRole(
      new NextRequest(
        'http://localhost:3000/api/v1/admin/users/22222222-2222-4222-8222-222222222222/role',
        {
          method: 'PATCH',
          body: JSON.stringify({ role: 'administrator' }),
        },
      ),
      { params: Promise.resolve({ id: '22222222-2222-4222-8222-222222222222' }) },
    );
    expect(roleRes.status).toBe(403);

    const assignRes = await postAssignDepartment(
      new NextRequest('http://localhost:3000/api/v1/admin/officers/assignments', {
        method: 'POST',
        body: JSON.stringify({
          userId: citizenProfile.id,
          departmentId: '10000000-0000-4000-8000-000000000001',
        }),
      }),
    );
    expect(assignRes.status).toBe(403);

    const selfEscalateProfileRes = await patchProfile(
      new NextRequest('http://localhost:3000/api/v1/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName: 'Citizen User', role: 'administrator' }),
      }),
    );
    expect(selfEscalateProfileRes.status).toBe(422);
  });

  it('handles OAuth callback cancellation, missing codes, and valid role-based redirects', async () => {
    const cancelledRes = await getAuthCallback(
      new NextRequest(
        'http://localhost:3000/auth/callback?error=access_denied&error_description=User%20cancelled',
      ),
    );
    expect(cancelledRes.status).toBe(307);
    expect(cancelledRes.headers.get('location')).toContain('/login?error=oauth_cancelled');

    const missingCodeRes = await getAuthCallback(
      new NextRequest('http://localhost:3000/auth/callback'),
    );
    expect(missingCodeRes.status).toBe(307);
    expect(missingCodeRes.headers.get('location')).toContain('/login?error=missing_auth_code');

    mocks.mockAuthExchangeCode.mockResolvedValueOnce({ error: null });
    mocks.mockAuthGetUser.mockResolvedValueOnce({
      data: {
        user: {
          id: '22222222-2222-4222-8222-222222222222',
          app_metadata: { provider: 'google' },
        },
      },
    });
    mocks.mockProfileSingle.mockResolvedValueOnce({
      data: { role: 'department_officer', is_active: true },
      error: null,
    });
    mocks.mockAdminInsert.mockResolvedValueOnce({ error: null });

    const officerCallbackRes = await getAuthCallback(
      new NextRequest('http://localhost:3000/auth/callback?code=valid-code&next=/admin'),
    );
    expect(officerCallbackRes.status).toBe(307);
    expect(officerCallbackRes.headers.get('location')).toBe('http://localhost:3000/dashboard');
  });

  it('permits administrator user listing, role updates, officer assignment, and valid profile updates', async () => {
    const adminProfile = {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'admin@civiclens.org',
      full_name: 'Primary Admin',
      phone: null,
      avatar_url: null,
      role: 'administrator',
      is_active: true,
      created_at: '2026-12-08T10:00:00Z',
      updated_at: '2026-12-08T10:00:00Z',
    };
    const targetUser = {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'officer@civiclens.org',
      full_name: 'Field Officer',
      phone: null,
      avatar_url: null,
      role: 'citizen',
      is_active: true,
      created_at: '2026-12-08T10:00:00Z',
      updated_at: '2026-12-08T10:00:00Z',
    };

    mocks.mockAuthGetUser.mockResolvedValue({
      data: { user: { id: adminProfile.id } },
      error: null,
    });
    mocks.mockProfileSingle.mockResolvedValue({ data: adminProfile, error: null });
    mocks.mockMembershipsEqActive.mockResolvedValue({ data: [], error: null });
    mocks.mockAdminInsert.mockResolvedValue({ error: null });

    const listRes = await getAdminUsers(
      new NextRequest('http://localhost:3000/api/v1/admin/users?page=1&pageSize=10'),
    );
    expect(listRes.status).toBe(200);

    const selfDemoteRes = await patchUserRole(
      new NextRequest(`http://localhost:3000/api/v1/admin/users/${adminProfile.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: 'citizen' }),
      }),
      { params: Promise.resolve({ id: adminProfile.id }) },
    );
    expect(selfDemoteRes.status).toBe(403);

    mocks.mockAdminProfileSingle
      .mockResolvedValueOnce({ data: { id: targetUser.id, role: 'citizen' }, error: null })
      .mockResolvedValueOnce({
        data: { ...targetUser, role: 'department_officer' },
        error: null,
      });

    const roleUpdateRes = await patchUserRole(
      new NextRequest(`http://localhost:3000/api/v1/admin/users/${targetUser.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: 'department_officer', reason: 'Assigned to Roads' }),
      }),
      { params: Promise.resolve({ id: targetUser.id }) },
    );
    expect(roleUpdateRes.status).toBe(200);
    expect(mocks.mockAdminInsert).toHaveBeenCalled();

    mocks.mockAdminProfileSingle.mockResolvedValueOnce({ data: targetUser, error: null });
    mocks.mockAdminDeptSingle.mockResolvedValueOnce({
      data: {
        id: '10000000-0000-4000-8000-000000000001',
        name: 'Roads & Infrastructure',
        code: 'ROADS',
        slug: 'roads',
        is_active: true,
      },
      error: null,
    });
    mocks.mockAdminUpsertSingle.mockResolvedValueOnce({
      data: {
        id: '44444444-4444-4444-8444-444444444444',
        user_id: targetUser.id,
        department_id: '10000000-0000-4000-8000-000000000001',
        is_primary: true,
        is_active: true,
        assigned_by: adminProfile.id,
        created_at: '2026-12-08T10:00:00Z',
        updated_at: '2026-12-08T10:00:00Z',
      },
      error: null,
    });

    const assignRes = await postAssignDepartment(
      new NextRequest('http://localhost:3000/api/v1/admin/officers/assignments', {
        method: 'POST',
        body: JSON.stringify({
          userId: targetUser.id,
          departmentId: '10000000-0000-4000-8000-000000000001',
          isPrimary: true,
        }),
      }),
    );
    expect(assignRes.status).toBe(201);

    const validProfileRes = await patchProfile(
      new NextRequest('http://localhost:3000/api/v1/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName: 'Primary Admin Updated', phone: '+91 9876543210' }),
      }),
    );
    expect(validProfileRes.status).toBe(200);
  });

  it('forwards Bearer accessToken to createServerSupabaseClient so RLS evaluates auth.uid()', async () => {
    const citizenId = '55555555-5555-4555-8555-555555555555';
    mocks.mockAuthGetUser.mockResolvedValueOnce({
      data: { user: { id: citizenId } },
      error: null,
    });
    mocks.mockProfileSingle.mockResolvedValueOnce({
      data: {
        id: citizenId,
        email: 'bearer.citizen@example.org',
        full_name: 'Bearer Citizen',
        phone: null,
        avatar_url: null,
        role: 'citizen',
        is_active: true,
        created_at: '2026-12-08T10:00:00Z',
        updated_at: '2026-12-08T10:00:00Z',
      },
      error: null,
    });

    const bearerRes = await getAuthMe(
      new NextRequest('http://localhost:3000/api/v1/auth/me', {
        headers: {
          Authorization: 'Bearer test-bearer-jwt',
        },
      }),
    );

    expect(bearerRes.status).toBe(200);
    expect(mocks.mockCreateServerSupabaseClient).toHaveBeenCalledWith(
      expect.objectContaining({
        accessToken: 'test-bearer-jwt',
      }),
    );
    expect(mocks.mockAuthGetUser).toHaveBeenCalledWith('test-bearer-jwt');
  });
});
