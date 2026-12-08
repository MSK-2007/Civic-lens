import type {
  AssignableOfficerSummary,
  AssignmentDetail,
  AttachmentWithUrl,
  Complaint,
  ComplaintDetail,
  ComplaintListItem,
  ComplaintPriority,
  ComplaintStatus,
  Department,
  Notification,
  PaginatedResult,
  StatusHistoryEntry,
} from '@civiclens/types';
import {
  canAccessDepartmentDashboard,
  getAllowedNextStatusesForRole,
  isAdministrator,
  type AuthContext,
} from '@civiclens/business-logic';
import { AppApiError } from '@civiclens/shared';
import {
  createAdminSupabaseClient,
  type Database,
  type ServerSupabaseClient,
} from '@civiclens/shared/supabase-server';
import {
  COMPLAINT_ATTACHMENTS_BUCKET,
  complaintListQuerySchema,
  MAX_ATTACHMENTS_PER_COMPLAINT,
} from '@civiclens/validation';

type ComplaintRow = Database['public']['Tables']['complaints']['Row'];
type DepartmentRow = Database['public']['Tables']['departments']['Row'];
type AssignmentRow = Database['public']['Tables']['complaint_assignments']['Row'];
type AttachmentRow = Database['public']['Tables']['complaint_attachments']['Row'];
type StatusHistoryRow = Database['public']['Tables']['complaint_status_history']['Row'];
type NotificationRow = Database['public']['Tables']['notifications']['Row'];

export function mapComplaintRow(row: ComplaintRow): Complaint {
  return {
    id: row.id,
    referenceNumber: row.reference_number,
    reporterId: row.reporter_id,
    departmentId: row.department_id,
    category: row.category,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    location: {
      latitude: row.latitude,
      longitude: row.longitude,
      address: row.address,
      ward: row.ward,
    },
    currentAssigneeId: row.current_assignee_id,
    slaDueAt: row.sla_due_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: row.resolved_at,
  };
}

export function mapDepartmentRow(row: DepartmentRow): Department {
  return {
    id: row.id,
    category: row.category,
    slug: row.slug,
    name: row.name,
    code: row.code,
    description: row.description,
    slaTargetHours: row.sla_target_hours,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapNotificationRow(row: NotificationRow): Notification {
  return {
    id: row.id,
    recipientId: row.recipient_id,
    complaintId: row.complaint_id,
    type: row.type,
    title: row.title,
    body: row.body,
    metadata:
      row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {},
    isRead: row.is_read,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

export function canViewComplaintRecord(
  authContext: AuthContext,
  complaint: Pick<ComplaintRow, 'reporter_id' | 'department_id'>,
): boolean {
  if (!authContext.isActive) return false;
  if (isAdministrator(authContext)) return true;
  if (complaint.reporter_id === authContext.userId) return true;
  if (authContext.role === 'department_officer') {
    return canAccessDepartmentDashboard(authContext, complaint.department_id);
  }
  return false;
}

export async function parseJsonRequestBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppApiError('BAD_REQUEST', 'Request body must be valid JSON.');
  }
}

export function sanitizeStorageFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() || 'attachment';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_');
  return cleaned.slice(0, 120) || 'attachment';
}

export function translateDatabaseError(message: string, fallback = 'Database error.'): AppApiError {
  const lower = message.toLowerCase();
  if (lower.includes('forbidden') || lower.includes('not authorized')) {
    return new AppApiError('FORBIDDEN', message);
  }
  if (lower.includes('does not exist') || lower.includes('not found')) {
    return new AppApiError('NOT_FOUND', message);
  }
  if (
    lower.includes('invalid complaint status transition') ||
    lower.includes('already in status') ||
    lower.includes('maximum of 5 attachments') ||
    lower.includes('reason of at least') ||
    lower.includes('exceeds permitted') ||
    lower.includes('not permitted') ||
    lower.includes('does not match') ||
    lower.includes('invalid storage path')
  ) {
    return new AppApiError('VALIDATION_ERROR', message);
  }
  return new AppApiError('INTERNAL_ERROR', `${fallback} ${message}`.trim());
}

async function fetchProfileSummaryMap(
  userIds: string[],
): Promise<Map<string, { fullName: string; email: string; phone: string | null; role: string }>> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  const map = new Map<
    string,
    { fullName: string; email: string; phone: string | null; role: string }
  >();
  if (uniqueIds.length === 0) return map;

  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from('profiles')
    .select('id, full_name, email, phone, role')
    .in('id', uniqueIds);

  for (const p of data ?? []) {
    map.set(p.id, {
      fullName: p.full_name,
      email: p.email,
      phone: p.phone,
      role: p.role,
    });
  }
  return map;
}

export async function listComplaintsScoped(params: {
  supabase: ServerSupabaseClient;
  authContext: AuthContext;
  rawQuery: Record<string, string | undefined>;
}): Promise<PaginatedResult<ComplaintListItem>> {
  const parsed = complaintListQuerySchema.parse(params.rawQuery);
  const { authContext, supabase } = params;

  if (authContext.role === 'citizen') {
    if (parsed.scope === 'department' || parsed.scope === 'all') {
      throw new AppApiError(
        'FORBIDDEN',
        'Citizens cannot browse department-wide complaint queues.',
      );
    }
  } else if (authContext.role === 'department_officer') {
    if (parsed.scope === 'all') {
      throw new AppApiError(
        'FORBIDDEN',
        'Department officers cannot query complaints across unassigned departments.',
      );
    }
    if (parsed.departmentId && !authContext.departmentIds.includes(parsed.departmentId)) {
      throw new AppApiError('FORBIDDEN', 'You are not assigned to the requested department.');
    }
  }

  let query = supabase
    .from('complaints')
    .select(
      'id, reference_number, reporter_id, department_id, category, title, description, status, priority, latitude, longitude, address, ward, current_assignee_id, sla_due_at, resolved_at, created_at, updated_at',
      { count: 'exact' },
    );

  // Explicit role scoping (defense-in-depth over PostgreSQL RLS)
  if (authContext.role === 'citizen' || parsed.scope === 'mine') {
    query = query.eq('reporter_id', authContext.userId);
  } else if (authContext.role === 'department_officer') {
    if (authContext.departmentIds.length === 0) {
      return {
        items: [],
        page: parsed.page,
        pageSize: parsed.pageSize,
        total: 0,
        totalPages: 1,
      };
    }
    query = query.in('department_id', [...authContext.departmentIds]);
  }

  if (parsed.departmentId) {
    query = query.eq('department_id', parsed.departmentId);
  }
  if (parsed.category) {
    query = query.eq('category', parsed.category);
  }
  if (parsed.status !== 'all') {
    query = query.eq('status', parsed.status);
  }
  if (parsed.priority !== 'all') {
    query = query.eq('priority', parsed.priority);
  }
  if (parsed.assignedToMe) {
    query = query.eq('current_assignee_id', authContext.userId);
  }
  if (parsed.unassignedOnly) {
    query = query.is('current_assignee_id', null);
  }
  if (parsed.dateFrom) {
    query = query.gte('created_at', parsed.dateFrom);
  }
  if (parsed.dateTo) {
    query = query.lte('created_at', parsed.dateTo);
  }

  if (parsed.search) {
    const cleanTerm = parsed.search.replace(/[,%*()]/g, ' ').trim();
    if (cleanTerm.length > 0) {
      query = query.or(
        `reference_number.ilike.%${cleanTerm}%,title.ilike.%${cleanTerm}%,description.ilike.%${cleanTerm}%,address.ilike.%${cleanTerm}%,ward.ilike.%${cleanTerm}%`,
      );
    }
  }

  const sortColMap: Record<typeof parsed.sortBy, string> = {
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    priority: 'priority',
    slaDueAt: 'sla_due_at',
    status: 'status',
  };
  query = query.order(sortColMap[parsed.sortBy], { ascending: parsed.sortOrder === 'asc' });

  const from = (parsed.page - 1) * parsed.pageSize;
  const to = from + parsed.pageSize - 1;
  const { data: rows, count, error } = await query.range(from, to);

  if (error) {
    throw translateDatabaseError(error.message, 'Failed to load complaints.');
  }

  const complaints = rows ?? [];
  const complaintIds = complaints.map((c) => c.id);
  const deptIds = [...new Set(complaints.map((c) => c.department_id))];
  const profileIds = complaints.flatMap((c) =>
    c.current_assignee_id ? [c.reporter_id, c.current_assignee_id] : [c.reporter_id],
  );

  const admin = createAdminSupabaseClient();
  const [deptsRes, attachmentsRes, profileMap] = await Promise.all([
    deptIds.length > 0
      ? supabase
          .from('departments')
          .select('id, name, code, slug, category, sla_target_hours')
          .in('id', deptIds)
      : Promise.resolve({ data: [] }),
    complaintIds.length > 0
      ? admin.from('complaint_attachments').select('complaint_id').in('complaint_id', complaintIds)
      : Promise.resolve({ data: [] }),
    fetchProfileSummaryMap(profileIds),
  ]);

  const deptMap = new Map(
    (deptsRes.data ?? []).map((d) => [
      d.id,
      {
        id: d.id,
        name: d.name,
        code: d.code,
        slug: d.slug,
        category: d.category,
        slaTargetHours: d.sla_target_hours,
      },
    ]),
  );

  const attachmentCounts = new Map<string, number>();
  for (const att of attachmentsRes.data ?? []) {
    attachmentCounts.set(att.complaint_id, (attachmentCounts.get(att.complaint_id) ?? 0) + 1);
  }

  const nowMs = Date.now();
  const items: ComplaintListItem[] = complaints.map((row) => {
    const dept = deptMap.get(row.department_id) ?? {
      id: row.department_id,
      name: 'Municipal Department',
      code: 'DEPT',
      slug: 'roads' as const,
      category: row.category,
      slaTargetHours: 48,
    };

    return {
      complaint: mapComplaintRow(row),
      department: dept,
      reporterName: profileMap.get(row.reporter_id)?.fullName ?? 'CivicLens Reporter',
      currentAssigneeName: row.current_assignee_id
        ? (profileMap.get(row.current_assignee_id)?.fullName ?? 'Assigned Officer')
        : null,
      attachmentCount: attachmentCounts.get(row.id) ?? 0,
      isSlaOverdue: row.status !== 'Resolved' && new Date(row.sla_due_at).getTime() < nowMs,
    };
  });

  const total = count ?? items.length;
  return {
    items,
    page: parsed.page,
    pageSize: parsed.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / parsed.pageSize)),
  };
}

export async function requireAuthorizedComplaintRow(params: {
  supabase: ServerSupabaseClient;
  authContext: AuthContext;
  complaintId: string;
}): Promise<ComplaintRow> {
  const { data: rlsRow } = await params.supabase
    .from('complaints')
    .select(
      'id, reference_number, reporter_id, department_id, category, title, description, status, priority, latitude, longitude, address, ward, current_assignee_id, sla_due_at, resolved_at, created_at, updated_at',
    )
    .eq('id', params.complaintId)
    .maybeSingle();

  if (rlsRow) {
    if (!canViewComplaintRecord(params.authContext, rlsRow)) {
      throw new AppApiError('FORBIDDEN', 'You are not authorized to access this complaint.');
    }
    return rlsRow;
  }

  const admin = createAdminSupabaseClient();
  const { data: existsRow } = await admin
    .from('complaints')
    .select('id, reporter_id, department_id')
    .eq('id', params.complaintId)
    .maybeSingle();

  if (!existsRow) {
    throw new AppApiError('NOT_FOUND', 'Complaint not found.');
  }

  throw new AppApiError('FORBIDDEN', 'You are not authorized to access this complaint.');
}

export async function buildComplaintDetailAuthorized(params: {
  supabase: ServerSupabaseClient;
  authContext: AuthContext;
  complaintId: string;
}): Promise<ComplaintDetail> {
  const row = await requireAuthorizedComplaintRow(params);
  const { supabase, authContext } = params;
  const admin = createAdminSupabaseClient();

  const [deptRes, assignmentsRes, attachmentsRes, historyRes, deptOfficersRes] = await Promise.all([
    supabase
      .from('departments')
      .select(
        'id, category, slug, name, code, description, sla_target_hours, is_active, created_at, updated_at',
      )
      .eq('id', row.department_id)
      .single(),
    supabase
      .from('complaint_assignments')
      .select(
        'id, complaint_id, department_id, assignee_id, assigned_by, notes, is_active, assigned_at, unassigned_at',
      )
      .eq('complaint_id', row.id)
      .order('assigned_at', { ascending: false }),
    supabase
      .from('complaint_attachments')
      .select(
        'id, complaint_id, uploaded_by, storage_bucket, storage_path, original_filename, mime_type, size_bytes, caption, created_at',
      )
      .eq('complaint_id', row.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('complaint_status_history')
      .select('id, complaint_id, from_status, to_status, changed_by, reason, metadata, created_at')
      .eq('complaint_id', row.id)
      .order('created_at', { ascending: true }),
    admin
      .from('user_departments')
      .select('user_id, is_primary')
      .eq('department_id', row.department_id)
      .eq('is_active', true),
  ]);

  if (deptRes.error || !deptRes.data) {
    throw new AppApiError('INTERNAL_ERROR', 'Failed to load complaint department metadata.');
  }

  const canAssign =
    isAdministrator(authContext) ||
    (authContext.role === 'department_officer' &&
      authContext.departmentIds.includes(row.department_id));

  const officerIds = canAssign ? (deptOfficersRes.data ?? []).map((o) => o.user_id) : [];
  const allUserIds = [
    row.reporter_id,
    ...(assignmentsRes.data ?? []).flatMap((a) => [a.assignee_id, a.assigned_by]),
    ...(attachmentsRes.data ?? []).map((att) => att.uploaded_by),
    ...(historyRes.data ?? []).map((h) => h.changed_by),
    ...officerIds,
  ];

  const [profileMap, adminsData] = await Promise.all([
    fetchProfileSummaryMap(allUserIds),
    canAssign
      ? admin
          .from('profiles')
          .select('id, full_name, email, role')
          .eq('role', 'administrator')
          .eq('is_active', true)
      : Promise.resolve({ data: [] }),
  ]);

  const storagePaths = (attachmentsRes.data ?? []).map((a) => a.storage_path);
  const signedUrlMap = new Map<string, string | null>();
  if (storagePaths.length > 0) {
    const { data: signedUrls } = await admin.storage
      .from(COMPLAINT_ATTACHMENTS_BUCKET)
      .createSignedUrls(storagePaths, 900);

    for (const item of signedUrls ?? []) {
      if (item.path) {
        signedUrlMap.set(item.path, item.signedUrl ?? null);
      }
    }
  }

  const assignmentHistory: AssignmentDetail[] = (assignmentsRes.data ?? []).map(
    (a: AssignmentRow) => ({
      id: a.id,
      complaintId: a.complaint_id,
      departmentId: a.department_id,
      assigneeId: a.assignee_id,
      assignedBy: a.assigned_by,
      notes: a.notes,
      isActive: a.is_active,
      assignedAt: a.assigned_at,
      unassignedAt: a.unassigned_at,
      assigneeName: profileMap.get(a.assignee_id)?.fullName ?? 'Assigned Officer',
      assigneeEmail: profileMap.get(a.assignee_id)?.email ?? '',
      assignedByName: profileMap.get(a.assigned_by)?.fullName ?? 'System Operator',
    }),
  );

  const attachments: AttachmentWithUrl[] = (attachmentsRes.data ?? []).map(
    (att: AttachmentRow) => ({
      id: att.id,
      complaintId: att.complaint_id,
      uploadedBy: att.uploaded_by,
      storageBucket: att.storage_bucket,
      storagePath: att.storage_path,
      originalFilename: att.original_filename,
      mimeType: att.mime_type,
      sizeBytes: att.size_bytes,
      caption: att.caption,
      createdAt: att.created_at,
      signedDownloadUrl: signedUrlMap.get(att.storage_path) ?? null,
      uploadedByName: profileMap.get(att.uploaded_by)?.fullName ?? 'User',
    }),
  );

  const statusHistory: StatusHistoryEntry[] = (historyRes.data ?? []).map(
    (h: StatusHistoryRow) => ({
      id: h.id,
      complaintId: h.complaint_id,
      fromStatus: h.from_status,
      toStatus: h.to_status,
      changedBy: h.changed_by,
      reason: h.reason,
      createdAt: h.created_at,
      changedByName: profileMap.get(h.changed_by)?.fullName ?? 'System',
      changedByRole: profileMap.get(h.changed_by)?.role ?? 'system',
    }),
  );

  const assignableMap = new Map<string, AssignableOfficerSummary>();
  if (canAssign) {
    for (const member of deptOfficersRes.data ?? []) {
      const p = profileMap.get(member.user_id);
      if (p && (p.role === 'department_officer' || p.role === 'administrator')) {
        assignableMap.set(member.user_id, {
          userId: member.user_id,
          fullName: p.fullName,
          email: p.email,
          isPrimary: member.is_primary,
          role: p.role,
        });
      }
    }
    for (const adm of adminsData.data ?? []) {
      if (!assignableMap.has(adm.id)) {
        assignableMap.set(adm.id, {
          userId: adm.id,
          fullName: adm.full_name,
          email: adm.email,
          isPrimary: false,
          role: 'administrator',
        });
      }
    }
  }

  const reporterSummary = profileMap.get(row.reporter_id);
  const canSeeReporterContact =
    row.reporter_id === authContext.userId ||
    isAdministrator(authContext) ||
    authContext.role === 'department_officer';

  const allowedNextStatuses: ComplaintStatus[] =
    authContext.role === 'citizen' && row.reporter_id !== authContext.userId
      ? []
      : getAllowedNextStatusesForRole(authContext.role, row.status);

  return {
    complaint: mapComplaintRow(row),
    department: mapDepartmentRow(deptRes.data),
    reporter: {
      id: row.reporter_id,
      fullName: reporterSummary?.fullName ?? 'Citizen Reporter',
      email: canSeeReporterContact ? (reporterSummary?.email ?? '') : '',
      phone: canSeeReporterContact ? (reporterSummary?.phone ?? null) : null,
    },
    activeAssignment: assignmentHistory.find((a) => a.isActive) ?? null,
    assignmentHistory,
    attachments,
    statusHistory,
    assignableOfficers: [...assignableMap.values()],
    allowedNextStatuses,
    canAssign,
    canUploadAttachment:
      attachments.length < MAX_ATTACHMENTS_PER_COMPLAINT &&
      (row.reporter_id === authContext.userId || canAssign),
  };
}

export async function listNotificationsForUser(params: {
  supabase: ServerSupabaseClient;
  userId: string;
  unreadOnly: boolean;
  page: number;
  pageSize: number;
}): Promise<{
  items: Notification[];
  unreadCount: number;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}> {
  let query = params.supabase
    .from('notifications')
    .select(
      'id, recipient_id, complaint_id, type, title, body, metadata, is_read, read_at, created_at',
      {
        count: 'exact',
      },
    )
    .eq('recipient_id', params.userId)
    .order('created_at', { ascending: false });

  if (params.unreadOnly) {
    query = query.eq('is_read', false);
  }

  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  const [listRes, unreadRes] = await Promise.all([
    query.range(from, to),
    params.supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', params.userId)
      .eq('is_read', false),
  ]);

  if (listRes.error) {
    throw translateDatabaseError(listRes.error.message, 'Failed to fetch notifications.');
  }

  const items = (listRes.data ?? []).map(mapNotificationRow);
  const total = listRes.count ?? items.length;

  return {
    items,
    unreadCount: unreadRes.count ?? 0,
    page: params.page,
    pageSize: params.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
  };
}

export type { ComplaintPriority };
