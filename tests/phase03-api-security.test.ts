import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const ROADS_DEPT_ID = '10000000-0000-4000-8000-000000000001';
const WATER_DEPT_ID = '10000000-0000-4000-8000-000000000003';
const CITIZEN_A_ID = '11111111-1111-4111-8111-111111111111';
const CITIZEN_B_ID = '22222222-2222-4222-8222-222222222222';
const OFFICER_ROADS_ID = '33333333-3333-4333-8333-333333333333';
const ADMIN_ID = '44444444-4444-4444-8444-444444444444';
const COMPLAINT_ROADS_ID = '55555555-5555-4555-8555-555555555555';
const COMPLAINT_WATER_ID = '66666666-6666-4666-8666-666666666666';
const ATTACHMENT_ID = '77777777-7777-4777-8777-777777777777';
const NOTIFICATION_ID = '88888888-8888-4888-8888-888888888888';

const mocks = vi.hoisted(() => {
  const state = {
    currentUserId: null as string | null,
    profile: null as Record<string, unknown> | null,
    memberships: [] as Array<Record<string, unknown>>,
    complaintsRlsRow: null as Record<string, unknown> | null,
    complaintsAdminRow: null as Record<string, unknown> | null,
    complaintsListRows: [] as Array<Record<string, unknown>>,
    attachmentCount: 0,
    attachmentRow: null as Record<string, unknown> | null,
    committedAttachmentRow: null as Record<string, unknown> | null,
    notificationRow: null as Record<string, unknown> | null,
    notificationsListRows: [] as Array<Record<string, unknown>>,
    unreadCount: 0,
  };

  const mockRpc = vi.fn();
  const mockCreateSignedUploadUrl = vi.fn(async (storagePath: string) => ({
    data: { signedUrl: `https://storage.local/upload/${storagePath}`, token: 'upload-tok' },
    error: null,
  }));
  const mockCreateSignedUrls = vi.fn(async (paths: string[]) => ({
    data: paths.map((p) => ({ path: p, signedUrl: `https://storage.local/read/${p}` })),
    error: null,
  }));
  const mockCreateSignedUrl = vi.fn(async (p: string) => ({
    data: { signedUrl: `https://storage.local/read/${p}` },
    error: null,
  }));
  const mockStorageRemove = vi.fn(async () => ({ data: [], error: null }));
  const mockUpdateNotifications = vi.fn(() => ({
    eq: () => ({
      eq: () => ({
        select: async () => ({
          data: [{ id: '88888888-8888-4888-8888-888888888888' }],
          error: null,
        }),
        then: (resolve: (v: unknown) => void) => resolve({ error: null }),
      }),
    }),
  }));

  const makeComplaintsListChain = () => {
    const chain: Record<string, unknown> = {
      eq: vi.fn(() => chain),
      in: vi.fn(() => chain),
      is: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      or: vi.fn(() => chain),
      order: vi.fn(() => chain),
      range: vi.fn(async () => ({
        data: state.complaintsListRows,
        count: state.complaintsListRows.length,
        error: null,
      })),
      maybeSingle: vi.fn(async () => ({ data: state.complaintsRlsRow, error: null })),
    };
    return chain;
  };

  const mockServerSupabase = {
    auth: {
      getUser: vi.fn(async () =>
        state.currentUserId
          ? { data: { user: { id: state.currentUserId } }, error: null }
          : { data: { user: null }, error: { message: 'No session' } },
      ),
    },
    rpc: mockRpc,
    storage: {
      from: vi.fn(() => ({
        createSignedUploadUrl: mockCreateSignedUploadUrl,
      })),
    },
    from: vi.fn((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({ data: state.profile, error: null }),
            }),
          }),
        };
      }
      if (table === 'user_departments') {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ data: state.memberships, error: null }),
            }),
          }),
        };
      }
      if (table === 'departments') {
        const deptRow = {
          id: '10000000-0000-4000-8000-000000000001',
          category: 'roads_infrastructure',
          slug: 'roads',
          name: 'Roads & Infrastructure',
          code: 'ROADS',
          description: 'Road repairs and potholes.',
          sla_target_hours: 48,
          is_active: true,
          created_at: '2026-12-08T10:00:00Z',
          updated_at: '2026-12-08T10:00:00Z',
        };
        return {
          select: () => ({
            in: async () => ({ data: [deptRow], error: null }),
            eq: () => ({
              single: async () => ({ data: deptRow, error: null }),
            }),
          }),
        };
      }
      if (table === 'complaints') {
        return {
          select: () => makeComplaintsListChain(),
        };
      }
      if (table === 'complaint_assignments' || table === 'complaint_status_history') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [], error: null }),
            }),
          }),
        };
      }
      if (table === 'complaint_attachments') {
        return {
          select: () => ({
            eq: (_col: string, _val: string) => ({
              eq: () => ({
                maybeSingle: async () => ({ data: state.attachmentRow, error: null }),
              }),
              order: async () => ({ data: [], error: null }),
              then: (resolve: (v: unknown) => void) =>
                resolve({ count: state.attachmentCount, error: null }),
            }),
          }),
          delete: () => ({
            eq: () => ({
              eq: async () => ({ error: null }),
            }),
          }),
        };
      }
      if (table === 'notifications') {
        return {
          select: (_cols?: string, opts?: { count?: string; head?: boolean }) => {
            if (opts?.head) {
              return {
                eq: () => ({
                  eq: async () => ({ count: state.unreadCount, error: null }),
                }),
              };
            }
            return {
              eq: () => ({
                maybeSingle: async () => ({ data: state.notificationRow, error: null }),
                order: () => ({
                  eq: () => ({
                    range: async () => ({
                      data: state.notificationsListRows,
                      count: state.notificationsListRows.length,
                      error: null,
                    }),
                  }),
                  range: async () => ({
                    data: state.notificationsListRows,
                    count: state.notificationsListRows.length,
                    error: null,
                  }),
                }),
              }),
            };
          },
          update: mockUpdateNotifications,
        };
      }
      return {};
    }),
  };

  const mockAdminSupabase = {
    storage: {
      from: vi.fn(() => ({
        createSignedUrls: mockCreateSignedUrls,
        createSignedUrl: mockCreateSignedUrl,
        remove: mockStorageRemove,
      })),
    },
    from: vi.fn((table: string) => {
      if (table === 'complaints') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: state.complaintsAdminRow, error: null }),
            }),
          }),
        };
      }
      if (table === 'complaint_attachments') {
        return {
          select: () => ({
            in: async () => ({ data: [], error: null }),
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: state.committedAttachmentRow, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === 'user_departments') {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ data: [], error: null }),
            }),
          }),
        };
      }
      if (table === 'profiles') {
        return {
          select: () => ({
            in: async () => ({ data: [], error: null }),
            eq: () => ({
              eq: async () => ({ data: [], error: null }),
            }),
          }),
        };
      }
      return { select: () => ({ in: async () => ({ data: [] }) }) };
    }),
  };

  return {
    state,
    mockRpc,
    mockCreateSignedUploadUrl,
    mockStorageRemove,
    mockServerSupabase,
    mockAdminSupabase,
  };
});

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ getAll: () => [], set: () => {} })),
}));

vi.mock('@civiclens/shared/supabase-server', async () => {
  const actual = await vi.importActual<typeof import('@civiclens/shared/supabase-server')>(
    '@civiclens/shared/supabase-server',
  );
  return {
    ...actual,
    createServerSupabaseClient: vi.fn(() => mocks.mockServerSupabase),
    createAdminSupabaseClient: vi.fn(() => mocks.mockAdminSupabase),
  };
});

import { GET as getComplaints, POST as postComplaint } from '@/app/api/v1/complaints/route';
import { GET as getComplaintDetail } from '@/app/api/v1/complaints/[id]/route';
import { PATCH as patchComplaintStatus } from '@/app/api/v1/complaints/[id]/status/route';
import { POST as postAssignComplaint } from '@/app/api/v1/complaints/[id]/assign/route';
import { POST as postAttachmentUploadUrl } from '@/app/api/v1/complaints/[id]/attachments/upload-url/route';
import { POST as postFinalizeAttachment } from '@/app/api/v1/complaints/[id]/attachments/route';
import { DELETE as deleteAttachment } from '@/app/api/v1/complaints/[id]/attachments/[attachmentId]/route';
import { POST as postAbandonedCleanup } from '@/app/api/v1/complaints/[id]/attachments/abandoned/route';
import { GET as getNotifications } from '@/app/api/v1/notifications/route';
import { PATCH as patchNotificationRead } from '@/app/api/v1/notifications/[id]/read/route';
import { POST as postReadAllNotifications } from '@/app/api/v1/notifications/read-all/route';

function setSession(
  role: 'citizen' | 'department_officer' | 'administrator',
  userId: string,
  deptIds: string[] = [],
) {
  mocks.state.currentUserId = userId;
  mocks.state.profile = {
    id: userId,
    email: `${role}@civiclens.org`,
    full_name: `Test ${role}`,
    phone: null,
    avatar_url: null,
    role,
    is_active: true,
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
  };
  mocks.state.memberships = deptIds.map((deptId, idx) => ({
    id: `99999999-9999-4999-8999-99999999999${idx}`,
    user_id: userId,
    department_id: deptId,
    is_primary: idx === 0,
    is_active: true,
    assigned_by: ADMIN_ID,
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
    departments: { name: 'Roads', code: 'ROADS', slug: 'roads' },
  }));
}

function makeComplaintRow(overrides: Record<string, unknown> = {}) {
  return {
    id: COMPLAINT_ROADS_ID,
    reference_number: 'CL-2026-000001',
    reporter_id: CITIZEN_A_ID,
    department_id: ROADS_DEPT_ID,
    category: 'roads_infrastructure',
    title: 'Collapsed drain cover near Ward 14',
    description: 'Deep hazard on main roadway causing two-wheeler accidents.',
    status: 'Reported',
    priority: 'Medium',
    latitude: 28.6139,
    longitude: 77.209,
    address: 'Ward 14 Main Road',
    ward: 'Ward 14',
    current_assignee_id: null,
    sla_due_at: '2026-12-10T10:00:00Z',
    resolved_at: null,
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
    ...overrides,
  };
}

describe('Phase 03 API Authorization, Isolation, Attachments & Notifications Tests', () => {
  afterEach(() => {
    vi.clearAllMocks();
    mocks.state.currentUserId = null;
    mocks.state.profile = null;
    mocks.state.memberships = [];
    mocks.state.complaintsRlsRow = null;
    mocks.state.complaintsAdminRow = null;
    mocks.state.complaintsListRows = [];
    mocks.state.attachmentCount = 0;
    mocks.state.attachmentRow = null;
    mocks.state.committedAttachmentRow = null;
    mocks.state.notificationRow = null;
    mocks.state.notificationsListRows = [];
    mocks.state.unreadCount = 0;
  });

  it('rejects unauthenticated callers on complaint and notification routes with 401', async () => {
    const resList = await getComplaints(new NextRequest('http://localhost:3000/api/v1/complaints'));
    expect(resList.status).toBe(401);

    const resNotif = await getNotifications(
      new NextRequest('http://localhost:3000/api/v1/notifications'),
    );
    expect(resNotif.status).toBe(401);
  });

  it('allows citizen complaint submission via RPC and blocks cross-citizen & privilege escalation actions', async () => {
    setSession('citizen', CITIZEN_A_ID);
    const createdRow = makeComplaintRow();
    mocks.mockRpc.mockResolvedValueOnce({ data: createdRow, error: null });

    const createRes = await postComplaint(
      new NextRequest('http://localhost:3000/api/v1/complaints', {
        method: 'POST',
        body: JSON.stringify({
          category: 'roads_infrastructure',
          title: 'Collapsed drain cover near Ward 14',
          description: 'Deep hazard on main roadway causing two-wheeler accidents.',
          location: { latitude: 28.6139, longitude: 77.209, address: 'Ward 14', ward: 'Ward 14' },
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    expect(mocks.mockRpc).toHaveBeenCalledWith(
      'create_complaint_with_history',
      expect.objectContaining({ p_category: 'roads_infrastructure' }),
    );

    // Citizen attempting extra protected field in strict schema fails 422
    const forgedPayloadRes = await postComplaint(
      new NextRequest('http://localhost:3000/api/v1/complaints', {
        method: 'POST',
        body: JSON.stringify({
          category: 'roads_infrastructure',
          title: 'Collapsed drain cover near Ward 14',
          description: 'Deep hazard on main roadway causing two-wheeler accidents.',
          location: { latitude: 28.6139, longitude: 77.209, address: null, ward: null },
          priority: 'Critical',
        }),
      }),
    );
    expect(forgedPayloadRes.status).toBe(422);

    // Citizen attempting scope=department fails 403
    const scopeRes = await getComplaints(
      new NextRequest('http://localhost:3000/api/v1/complaints?scope=department'),
    );
    expect(scopeRes.status).toBe(403);

    // Citizen A attempting to view Citizen B complaint returns 403
    mocks.state.complaintsRlsRow = null;
    mocks.state.complaintsAdminRow = {
      id: COMPLAINT_WATER_ID,
      reporter_id: CITIZEN_B_ID,
      department_id: WATER_DEPT_ID,
    };
    const otherDetailRes = await getComplaintDetail(
      new NextRequest(`http://localhost:3000/api/v1/complaints/${COMPLAINT_WATER_ID}`),
      { params: Promise.resolve({ id: COMPLAINT_WATER_ID }) },
    );
    expect(otherDetailRes.status).toBe(403);

    // Citizen cannot assign complaint (403)
    const citizenAssignRes = await postAssignComplaint(
      new NextRequest(`http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/assign`, {
        method: 'POST',
        body: JSON.stringify({ assigneeId: OFFICER_ROADS_ID }),
      }),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(citizenAssignRes.status).toBe(403);

    // Citizen cannot transition Reported -> In Progress (403)
    mocks.state.complaintsRlsRow = makeComplaintRow({ status: 'Reported' });
    const badCitizenTransition = await patchComplaintStatus(
      new NextRequest(`http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ toStatus: 'In Progress' }),
      }),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(badCitizenTransition.status).toBe(403);

    // Citizen CAN reopen own Resolved complaint with valid reason
    mocks.state.complaintsRlsRow = makeComplaintRow({ status: 'Resolved' });
    mocks.mockRpc.mockResolvedValueOnce({
      data: makeComplaintRow({ status: 'Reopened' }),
      error: null,
    });
    const reopenRes = await patchComplaintStatus(
      new NextRequest(`http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          toStatus: 'Reopened',
          reason: 'Street pothole resurfaced poorly and broke again',
        }),
      }),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(reopenRes.status).toBe(200);
  });

  it('enforces officer department isolation while allowing authorized assignments and transitions', async () => {
    setSession('department_officer', OFFICER_ROADS_ID, [ROADS_DEPT_ID]);

    // Blocked from querying another department explicitly or scope=all
    const waterListRes = await getComplaints(
      new NextRequest(`http://localhost:3000/api/v1/complaints?departmentId=${WATER_DEPT_ID}`),
    );
    expect(waterListRes.status).toBe(403);

    const allScopeRes = await getComplaints(
      new NextRequest('http://localhost:3000/api/v1/complaints?scope=all'),
    );
    expect(allScopeRes.status).toBe(403);

    // Blocked from assigning a WATER complaint
    mocks.state.complaintsRlsRow = makeComplaintRow({
      id: COMPLAINT_WATER_ID,
      department_id: WATER_DEPT_ID,
      reporter_id: CITIZEN_B_ID,
    });
    const crossDeptAssign = await postAssignComplaint(
      new NextRequest(`http://localhost:3000/api/v1/complaints/${COMPLAINT_WATER_ID}/assign`, {
        method: 'POST',
        body: JSON.stringify({ assigneeId: OFFICER_ROADS_ID }),
      }),
      { params: Promise.resolve({ id: COMPLAINT_WATER_ID }) },
    );
    expect(crossDeptAssign.status).toBe(403);

    // Allowed on ROADS complaint via RPC
    mocks.state.complaintsRlsRow = makeComplaintRow();
    mocks.mockRpc.mockResolvedValueOnce({
      data: {
        id: '99999999-9999-4999-8999-999999999990',
        complaint_id: COMPLAINT_ROADS_ID,
        department_id: ROADS_DEPT_ID,
        assignee_id: OFFICER_ROADS_ID,
        assigned_by: OFFICER_ROADS_ID,
        notes: 'Dispatching inspection crew',
        is_active: true,
        assigned_at: '2026-12-08T10:05:00Z',
        unassigned_at: null,
      },
      error: null,
    });

    const roadsAssignRes = await postAssignComplaint(
      new NextRequest(`http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          assigneeId: OFFICER_ROADS_ID,
          notes: 'Dispatching inspection crew',
        }),
      }),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(roadsAssignRes.status).toBe(201);

    // Rejects invalid state transition (Reported -> Resolved directly)
    const invalidStateRes = await patchComplaintStatus(
      new NextRequest(`http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ toStatus: 'Resolved' }),
      }),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(invalidStateRes.status).toBe(422);
  });

  it('enforces attachment cap, MIME rules, path prefix ownership, and abandoned cleanup safety', async () => {
    setSession('citizen', CITIZEN_A_ID);
    mocks.state.complaintsRlsRow = makeComplaintRow();
    mocks.state.attachmentCount = 5;

    const overLimitRes = await postAttachmentUploadUrl(
      new NextRequest(
        `http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/attachments/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            filename: 'extra.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: 2048,
          }),
        },
      ),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(overLimitRes.status).toBe(422);

    mocks.state.attachmentCount = 1;
    const okIntentRes = await postAttachmentUploadUrl(
      new NextRequest(
        `http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/attachments/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            filename: '../my evidence?.png',
            mimeType: 'image/png',
            sizeBytes: 4096,
          }),
        },
      ),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(okIntentRes.status).toBe(200);
    const intentBody = await okIntentRes.json();
    expect(intentBody.data.storagePath).toContain(`${ROADS_DEPT_ID}/${COMPLAINT_ROADS_ID}/`);

    // Finalize attachment calls transactional RPC
    mocks.mockRpc.mockResolvedValueOnce({
      data: {
        id: ATTACHMENT_ID,
        complaint_id: COMPLAINT_ROADS_ID,
        uploaded_by: CITIZEN_A_ID,
        storage_bucket: 'complaint-attachments',
        storage_path: `${ROADS_DEPT_ID}/${COMPLAINT_ROADS_ID}/${ATTACHMENT_ID}_photo.png`,
        original_filename: 'photo.png',
        mime_type: 'image/png',
        size_bytes: 4096,
        caption: 'Front view',
        created_at: '2026-12-08T10:10:00Z',
      },
      error: null,
    });
    const finalizeRes = await postFinalizeAttachment(
      new NextRequest(`http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/attachments`, {
        method: 'POST',
        body: JSON.stringify({
          attachmentId: ATTACHMENT_ID,
          storagePath: `${ROADS_DEPT_ID}/${COMPLAINT_ROADS_ID}/${ATTACHMENT_ID}_photo.png`,
          originalFilename: 'photo.png',
          mimeType: 'image/png',
          sizeBytes: 4096,
          caption: 'Front view',
        }),
      }),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(finalizeRes.status).toBe(201);

    // Abandoned cleanup refuses deleting another complaint's prefix (403)
    const badPrefixCleanup = await postAbandonedCleanup(
      new NextRequest(
        `http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/attachments/abandoned`,
        {
          method: 'POST',
          body: JSON.stringify({
            storagePath: `${WATER_DEPT_ID}/${COMPLAINT_WATER_ID}/other.png`,
          }),
        },
      ),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(badPrefixCleanup.status).toBe(403);

    // Abandoned cleanup refuses deleting already-committed attachment (409)
    mocks.state.committedAttachmentRow = { id: ATTACHMENT_ID };
    const committedCleanup = await postAbandonedCleanup(
      new NextRequest(
        `http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/attachments/abandoned`,
        {
          method: 'POST',
          body: JSON.stringify({
            storagePath: `${ROADS_DEPT_ID}/${COMPLAINT_ROADS_ID}/${ATTACHMENT_ID}_photo.png`,
          }),
        },
      ),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(committedCleanup.status).toBe(409);

    // Citizen cannot delete attachment once status leaves Reported (403); Admin can (200)
    mocks.state.complaintsRlsRow = makeComplaintRow({ status: 'In Progress' });
    mocks.state.attachmentRow = {
      id: ATTACHMENT_ID,
      uploaded_by: CITIZEN_A_ID,
      storage_path: `${ROADS_DEPT_ID}/${COMPLAINT_ROADS_ID}/${ATTACHMENT_ID}_photo.png`,
    };
    const citDeleteRes = await deleteAttachment(
      new NextRequest(
        `http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/attachments/${ATTACHMENT_ID}`,
        {
          method: 'DELETE',
        },
      ),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID, attachmentId: ATTACHMENT_ID }) },
    );
    expect(citDeleteRes.status).toBe(403);

    setSession('administrator', ADMIN_ID);
    const admDeleteRes = await deleteAttachment(
      new NextRequest(
        `http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/attachments/${ATTACHMENT_ID}`,
        {
          method: 'DELETE',
        },
      ),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID, attachmentId: ATTACHMENT_ID }) },
    );
    expect(admDeleteRes.status).toBe(200);
    expect(mocks.mockStorageRemove).toHaveBeenCalled();
  });

  it('protects notification privacy across users and supports read/read-all actions', async () => {
    setSession('citizen', CITIZEN_A_ID);
    mocks.state.notificationRow = {
      id: NOTIFICATION_ID,
      recipient_id: CITIZEN_B_ID,
      is_read: false,
    };

    const otherReadRes = await patchNotificationRead(
      new NextRequest(`http://localhost:3000/api/v1/notifications/${NOTIFICATION_ID}/read`, {
        method: 'PATCH',
      }),
      { params: Promise.resolve({ id: NOTIFICATION_ID }) },
    );
    expect(otherReadRes.status).toBe(404);

    mocks.state.notificationRow = {
      id: NOTIFICATION_ID,
      recipient_id: CITIZEN_A_ID,
      is_read: false,
    };
    const ownReadRes = await patchNotificationRead(
      new NextRequest(`http://localhost:3000/api/v1/notifications/${NOTIFICATION_ID}/read`, {
        method: 'PATCH',
      }),
      { params: Promise.resolve({ id: NOTIFICATION_ID }) },
    );
    expect(ownReadRes.status).toBe(200);

    const readAllRes = await postReadAllNotifications(
      new NextRequest('http://localhost:3000/api/v1/notifications/read-all', {
        method: 'POST',
      }),
    );
    expect(readAllRes.status).toBe(200);
    const readAllBody = await readAllRes.json();
    expect(readAllBody.data.updatedCount).toBe(1);

    // Suspended users cannot access or mutate notifications (403 FORBIDDEN)
    mocks.state.profile = {
      ...mocks.state.profile!,
      is_active: false,
    };
    const suspendedGetNotif = await getNotifications(
      new NextRequest('http://localhost:3000/api/v1/notifications'),
    );
    expect(suspendedGetNotif.status).toBe(403);

    const suspendedReadNotif = await patchNotificationRead(
      new NextRequest(`http://localhost:3000/api/v1/notifications/${NOTIFICATION_ID}/read`, {
        method: 'PATCH',
      }),
      { params: Promise.resolve({ id: NOTIFICATION_ID }) },
    );
    expect(suspendedReadNotif.status).toBe(403);
  });

  it('rejects malformed UUIDs, wrong folder depth, and cross-department Storage paths cleanly', async () => {
    setSession('citizen', CITIZEN_A_ID);
    mocks.state.complaintsRlsRow = makeComplaintRow();

    const malformedCleanup = await postAbandonedCleanup(
      new NextRequest(
        `http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/attachments/abandoned`,
        {
          method: 'POST',
          body: JSON.stringify({
            storagePath: `------------------------------------/${COMPLAINT_ROADS_ID}/bad.png`,
          }),
        },
      ),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(malformedCleanup.status).toBe(422);

    const deepFolderFinalize = await postFinalizeAttachment(
      new NextRequest(`http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/attachments`, {
        method: 'POST',
        body: JSON.stringify({
          attachmentId: ATTACHMENT_ID,
          storagePath: `${ROADS_DEPT_ID}/${COMPLAINT_ROADS_ID}/extra-folder/${ATTACHMENT_ID}_photo.png`,
          originalFilename: 'photo.png',
          mimeType: 'image/png',
          sizeBytes: 4096,
        }),
      }),
      { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
    );
    expect(deepFolderFinalize.status).toBe(422);
  });
});
