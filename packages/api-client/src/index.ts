import type {
  AdminAuditLog,
  AdminUserSummary,
  AiClassificationResult,
  AiGovernanceOverview,
  AiPriorityResult,
  AiProcessingStatus,
  AiRecommendationRecord,
  AiRecommendationType,
  AiReviewStatus,
  ApiErrorCode,
  ApiErrorDetail,
  ApiResponse,
  AssignmentDetail,
  AttachmentWithUrl,
  BatchAssignResult,
  CommandOperationalMetrics,
  Complaint,
  ComplaintDetail,
  ComplaintEmbeddingStatus,
  ComplaintListItem,
  ComplaintPriority,
  ComplaintRelationshipKind,
  ComplaintRelationshipRecord,
  ComplaintStatus,
  Department,
  DepartmentCategory,
  GeoLocation,
  NotificationsFeedData,
  OfficerWorkloadSummary,
  PaginatedResult,
  Permission,
  SemanticDuplicateMatch,
  SlaState,
  User,
  UserDepartmentMembership,
  UserRole,
  UserSecurityEvent,
} from '@civiclens/types';
import {
  abandonedAttachmentCleanupSchema,
  adminAssignDepartmentSchema,
  adminUpdateAssignmentStatusSchema,
  adminUpdateUserRoleSchema,
  adminUpdateUserStatusSchema,
  aiClassifyRequestSchema,
  aiDuplicatesRequestSchema,
  aiPriorityRequestSchema,
  aiRecommendationRegenerateSchema,
  aiRecommendationReviewSchema,
  aiRelatedRequestSchema,
  aiRelationshipUpsertSchema,
  assignComplaintInputSchema,
  attachmentUploadIntentSchema,
  batchAssignInputSchema,
  complaintEscalateInputSchema,
  createComplaintInputSchema,
  finalizeAttachmentInputSchema,
  updateComplaintStatusInputSchema,
  updateProfileInputSchema,
} from '@civiclens/validation';

export interface HealthCheckData {
  status: 'healthy' | 'degraded' | 'unhealthy';
  service: string;
  version: string;
  timestamp: string;
  checks: {
    environment: {
      ok: boolean;
      message: string;
    };
    database: {
      ok: boolean;
      latencyMs: number | null;
      message: string;
    };
    ai: {
      configured: boolean;
      liveInferenceEnabled: boolean;
      model?: string;
      embeddingModel?: string;
      embeddingDimensions?: number;
      embeddingCompatible?: boolean;
      message: string;
    };
  };
}

export interface ProfileData {
  user: User;
  departmentIds: string[];
  departmentMemberships?: UserDepartmentMembership[];
  securityEvents?: UserSecurityEvent[];
}

export interface AuthSessionData {
  user: User;
  role: UserRole;
  permissions: Permission[];
  departmentIds: string[];
  departmentMemberships: UserDepartmentMembership[];
  defaultHomeRoute: '/citizen' | '/dashboard' | '/admin';
}

export interface DepartmentsListData {
  departments: Department[];
}

export interface AdminDepartmentOverview {
  department: Department;
  activeOfficerCount: number;
  officers: Array<{
    assignmentId: string;
    userId: string;
    fullName: string;
    email: string;
    isPrimary: boolean;
    isUserActive: boolean;
  }>;
}

export interface AttachmentUploadIntentData {
  attachmentId: string;
  storageBucket: string;
  storagePath: string;
  signedUploadUrl: string;
  token: string;
}

export class CivicLensApiClientError extends Error {
  public readonly code: ApiErrorCode;
  public readonly statusCode: number;
  public readonly requestId?: string;
  public readonly details?: ApiErrorDetail[];

  constructor(params: {
    code: ApiErrorCode;
    message: string;
    statusCode: number;
    requestId?: string;
    details?: ApiErrorDetail[];
  }) {
    super(params.message);
    this.name = 'CivicLensApiClientError';
    this.code = params.code;
    this.statusCode = params.statusCode;
    this.requestId = params.requestId;
    this.details = params.details;
  }
}

export interface CivicLensApiClientConfig {
  baseUrl: string;
  getAccessToken?: () => Promise<string | null> | string | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export class CivicLensApiClient {
  private readonly baseUrl: string;
  private readonly getAccessToken?: () => Promise<string | null> | string | null;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(config: CivicLensApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.getAccessToken = config.getAccessToken;
    this.timeoutMs = config.timeoutMs ?? 15000;
    const providedFetch = config.fetchImpl;
    this.fetchImpl = providedFetch
      ? providedFetch === globalThis.fetch
        ? (...args) => globalThis.fetch(...args)
        : providedFetch
      : (...args) => globalThis.fetch(...args);
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');

    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (this.getAccessToken) {
      const token = await this.getAccessToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }

    const fetchFn = this.fetchImpl;
    const controller =
      typeof AbortController !== 'undefined' && !init.signal ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : null;

    let response: Response;
    try {
      response = await fetchFn(`${this.baseUrl}${path}`, {
        ...init,
        headers,
        signal: init.signal ?? controller?.signal,
      });
    } catch (error) {
      if (controller?.signal.aborted) {
        throw new CivicLensApiClientError({
          code: 'SERVICE_UNAVAILABLE',
          message: 'Request timed out. Please check your connection and try again.',
          statusCode: 504,
        });
      }
      throw error;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }

    let payload: ApiResponse<T> | null = null;
    try {
      payload = (await response.json()) as ApiResponse<T>;
    } catch {
      throw new CivicLensApiClientError({
        code: 'INTERNAL_ERROR',
        message: `Invalid JSON response from ${path} (HTTP ${response.status})`,
        statusCode: response.status,
      });
    }

    if (!payload || typeof payload !== 'object' || !('success' in payload)) {
      throw new CivicLensApiClientError({
        code: 'INTERNAL_ERROR',
        message: `Unexpected API response format from ${path}`,
        statusCode: response.status,
      });
    }

    if (!payload.success) {
      throw new CivicLensApiClientError({
        code: payload.error.code,
        message: payload.error.message,
        statusCode: response.status,
        requestId: payload.error.requestId,
        details: payload.error.details,
      });
    }

    return payload.data;
  }

  public getHealth(): Promise<HealthCheckData> {
    return this.request<HealthCheckData>('/api/v1/health', { method: 'GET' });
  }

  public getAuthMe(): Promise<AuthSessionData> {
    return this.request<AuthSessionData>('/api/v1/auth/me', { method: 'GET' });
  }

  public recordSecurityEvent(eventType: string, provider?: string): Promise<{ recorded: boolean }> {
    return this.request<{ recorded: boolean }>('/api/v1/auth/events', {
      method: 'POST',
      keepalive: true,
      body: JSON.stringify({ eventType, provider }),
    });
  }

  public logoutServerSession(): Promise<{ signedOut: boolean }> {
    return this.request<{ signedOut: boolean }>('/api/v1/auth/logout', { method: 'POST' });
  }

  public getProfile(): Promise<ProfileData> {
    return this.request<ProfileData>('/api/v1/profile', { method: 'GET' });
  }

  public updateProfile(input: {
    fullName?: string;
    phone?: string | null;
    avatarUrl?: string | null;
  }): Promise<ProfileData> {
    const validated = updateProfileInputSchema.parse(input);
    return this.request<ProfileData>('/api/v1/profile', {
      method: 'PATCH',
      body: JSON.stringify(validated),
    });
  }

  public listDepartments(): Promise<DepartmentsListData> {
    return this.request<DepartmentsListData>('/api/v1/departments', { method: 'GET' });
  }

  public listAdminUsers(params?: {
    search?: string;
    role?: UserRole | 'all';
    status?: 'all' | 'active' | 'suspended';
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<AdminUserSummary>> {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.role) query.set('role', params.role);
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.pageSize) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    return this.request<PaginatedResult<AdminUserSummary>>(
      `/api/v1/admin/users${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  public getAdminUser(userId: string): Promise<{
    user: User;
    departmentMemberships: UserDepartmentMembership[];
    securityEvents: UserSecurityEvent[];
    auditLogs: AdminAuditLog[];
  }> {
    return this.request(`/api/v1/admin/users/${encodeURIComponent(userId)}`, { method: 'GET' });
  }

  public updateAdminUserRole(
    userId: string,
    input: { role: UserRole; reason?: string },
  ): Promise<{ user: User }> {
    const validated = adminUpdateUserRoleSchema.parse(input);
    return this.request(`/api/v1/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify(validated),
    });
  }

  public updateAdminUserStatus(
    userId: string,
    input: { isActive: boolean; reason: string },
  ): Promise<{ user: User }> {
    const validated = adminUpdateUserStatusSchema.parse(input);
    return this.request(`/api/v1/admin/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(validated),
    });
  }

  public listAdminDepartments(): Promise<{ departments: AdminDepartmentOverview[] }> {
    return this.request('/api/v1/admin/departments', { method: 'GET' });
  }

  public assignOfficerDepartment(input: {
    userId: string;
    departmentId: string;
    isPrimary?: boolean;
    promoteToOfficerIfCitizen?: boolean;
    reason?: string;
  }): Promise<{ membership: UserDepartmentMembership }> {
    const validated = adminAssignDepartmentSchema.parse(input);
    return this.request('/api/v1/admin/officers/assignments', {
      method: 'POST',
      body: JSON.stringify(validated),
    });
  }

  public updateDepartmentAssignment(
    assignmentId: string,
    input: { isActive: boolean; isPrimary?: boolean; reason?: string },
  ): Promise<{ membership: UserDepartmentMembership }> {
    const validated = adminUpdateAssignmentStatusSchema.parse(input);
    return this.request(`/api/v1/admin/officers/assignments/${encodeURIComponent(assignmentId)}`, {
      method: 'PATCH',
      body: JSON.stringify(validated),
    });
  }

  public listAuditLogs(params?: {
    action?: string;
    actorId?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<AdminAuditLog>> {
    const query = new URLSearchParams();
    if (params?.action) query.set('action', params.action);
    if (params?.actorId) query.set('actorId', params.actorId);
    if (params?.page) query.set('page', String(params.page));
    if (params?.pageSize) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    return this.request(`/api/v1/admin/audit-logs${qs ? `?${qs}` : ''}`, { method: 'GET' });
  }

  public createComplaint(input: {
    category: DepartmentCategory;
    title: string;
    description: string;
    location: GeoLocation;
  }): Promise<{ complaint: Complaint; department: Department }> {
    const validated = createComplaintInputSchema.parse(input);
    return this.request('/api/v1/complaints', {
      method: 'POST',
      body: JSON.stringify(validated),
    });
  }

  public listComplaints(params?: {
    search?: string;
    scope?: 'auto' | 'mine' | 'department' | 'all';
    status?: ComplaintStatus | 'all';
    priority?: ComplaintPriority | 'all';
    departmentId?: string;
    category?: DepartmentCategory;
    slaStatus?: SlaState | 'all';
    escalatedOnly?: boolean;
    assignedToMe?: boolean;
    unassignedOnly?: boolean;
    dateFrom?: string;
    dateTo?: string;
    sortBy?: 'createdAt' | 'updatedAt' | 'priority' | 'slaDueAt' | 'status';
    sortOrder?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<ComplaintListItem>> {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.scope) query.set('scope', params.scope);
    if (params?.status) query.set('status', params.status);
    if (params?.priority) query.set('priority', params.priority);
    if (params?.departmentId) query.set('departmentId', params.departmentId);
    if (params?.category) query.set('category', params.category);
    if (params?.slaStatus) query.set('slaStatus', params.slaStatus);
    if (params?.escalatedOnly !== undefined) {
      query.set('escalatedOnly', String(params.escalatedOnly));
    }
    if (params?.assignedToMe !== undefined) query.set('assignedToMe', String(params.assignedToMe));
    if (params?.unassignedOnly !== undefined) {
      query.set('unassignedOnly', String(params.unassignedOnly));
    }
    if (params?.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params?.dateTo) query.set('dateTo', params.dateTo);
    if (params?.sortBy) query.set('sortBy', params.sortBy);
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    if (params?.page) query.set('page', String(params.page));
    if (params?.pageSize) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    return this.request<PaginatedResult<ComplaintListItem>>(
      `/api/v1/complaints${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  public getComplaintDetail(complaintId: string): Promise<ComplaintDetail> {
    return this.request<ComplaintDetail>(`/api/v1/complaints/${encodeURIComponent(complaintId)}`, {
      method: 'GET',
    });
  }

  public updateComplaintStatus(
    complaintId: string,
    input: { toStatus: ComplaintStatus; reason?: string },
  ): Promise<{ complaint: Complaint }> {
    const validated = updateComplaintStatusInputSchema.parse(input);
    return this.request<{ complaint: Complaint }>(
      `/api/v1/complaints/${encodeURIComponent(complaintId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(validated),
      },
    );
  }

  public assignComplaint(
    complaintId: string,
    input: { assigneeId: string; notes?: string },
  ): Promise<{ assignment: AssignmentDetail }> {
    const validated = assignComplaintInputSchema.parse(input);
    return this.request<{ assignment: AssignmentDetail }>(
      `/api/v1/complaints/${encodeURIComponent(complaintId)}/assign`,
      {
        method: 'POST',
        body: JSON.stringify(validated),
      },
    );
  }

  public batchAssignComplaints(input: {
    complaintIds: string[];
    assigneeId: string;
    notes?: string;
  }): Promise<BatchAssignResult> {
    const validated = batchAssignInputSchema.parse(input);
    return this.request<BatchAssignResult>('/api/v1/complaints/batch-assign', {
      method: 'POST',
      body: JSON.stringify(validated),
    });
  }

  public escalateComplaint(
    complaintId: string,
    input: { priority?: ComplaintPriority; reason: string },
  ): Promise<{ complaint: Complaint }> {
    const validated = complaintEscalateInputSchema.parse(input);
    return this.request<{ complaint: Complaint }>(
      `/api/v1/complaints/${encodeURIComponent(complaintId)}/escalate`,
      {
        method: 'POST',
        body: JSON.stringify(validated),
      },
    );
  }

  public getOperationalMetrics(params?: {
    departmentId?: string;
  }): Promise<CommandOperationalMetrics> {
    const query = new URLSearchParams();
    if (params?.departmentId) query.set('departmentId', params.departmentId);
    const qs = query.toString();
    return this.request<CommandOperationalMetrics>(
      `/api/v1/operations/metrics${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  public getOfficerWorkloads(params?: {
    departmentId?: string;
  }): Promise<{ workloads: OfficerWorkloadSummary[] }> {
    const query = new URLSearchParams();
    if (params?.departmentId) query.set('departmentId', params.departmentId);
    const qs = query.toString();
    return this.request<{ workloads: OfficerWorkloadSummary[] }>(
      `/api/v1/operations/workloads${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
  }

  public buildOperationsExportUrl(params?: {
    search?: string;
    scope?: 'auto' | 'mine' | 'department' | 'all';
    status?: ComplaintStatus | 'all';
    priority?: ComplaintPriority | 'all';
    departmentId?: string;
    category?: DepartmentCategory;
    slaStatus?: SlaState | 'all';
    escalatedOnly?: boolean;
    assignedToMe?: boolean;
    unassignedOnly?: boolean;
    sortBy?: 'createdAt' | 'updatedAt' | 'priority' | 'slaDueAt' | 'status';
    sortOrder?: 'asc' | 'desc';
    limit?: number;
  }): string {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.scope) query.set('scope', params.scope);
    if (params?.status) query.set('status', params.status);
    if (params?.priority) query.set('priority', params.priority);
    if (params?.departmentId) query.set('departmentId', params.departmentId);
    if (params?.category) query.set('category', params.category);
    if (params?.slaStatus) query.set('slaStatus', params.slaStatus);
    if (params?.escalatedOnly !== undefined) {
      query.set('escalatedOnly', String(params.escalatedOnly));
    }
    if (params?.assignedToMe !== undefined) query.set('assignedToMe', String(params.assignedToMe));
    if (params?.unassignedOnly !== undefined) {
      query.set('unassignedOnly', String(params.unassignedOnly));
    }
    if (params?.sortBy) query.set('sortBy', params.sortBy);
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return `${this.baseUrl}/api/v1/operations/export${qs ? `?${qs}` : ''}`;
  }

  public createAttachmentUploadUrl(
    complaintId: string,
    input: { filename: string; mimeType: string; sizeBytes: number; caption?: string },
  ): Promise<AttachmentUploadIntentData> {
    const validated = attachmentUploadIntentSchema.parse(input);
    return this.request<AttachmentUploadIntentData>(
      `/api/v1/complaints/${encodeURIComponent(complaintId)}/attachments/upload-url`,
      {
        method: 'POST',
        body: JSON.stringify(validated),
      },
    );
  }

  public finalizeAttachment(
    complaintId: string,
    input: {
      attachmentId: string;
      storagePath: string;
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
      caption?: string | null;
    },
  ): Promise<{ attachment: AttachmentWithUrl }> {
    const validated = finalizeAttachmentInputSchema.parse(input);
    return this.request<{ attachment: AttachmentWithUrl }>(
      `/api/v1/complaints/${encodeURIComponent(complaintId)}/attachments`,
      {
        method: 'POST',
        body: JSON.stringify(validated),
      },
    );
  }

  public deleteAttachment(
    complaintId: string,
    attachmentId: string,
  ): Promise<{ deleted: boolean }> {
    return this.request<{ deleted: boolean }>(
      `/api/v1/complaints/${encodeURIComponent(complaintId)}/attachments/${encodeURIComponent(attachmentId)}`,
      { method: 'DELETE' },
    );
  }

  public cleanupAbandonedAttachment(
    complaintId: string,
    storagePath: string,
  ): Promise<{ cleaned: boolean }> {
    const validated = abandonedAttachmentCleanupSchema.parse({ storagePath });
    return this.request<{ cleaned: boolean }>(
      `/api/v1/complaints/${encodeURIComponent(complaintId)}/attachments/abandoned`,
      {
        method: 'POST',
        body: JSON.stringify(validated),
      },
    );
  }

  public listNotifications(params?: {
    unreadOnly?: boolean;
    page?: number;
    pageSize?: number;
  }): Promise<NotificationsFeedData> {
    const query = new URLSearchParams();
    if (params?.unreadOnly !== undefined) query.set('unreadOnly', String(params.unreadOnly));
    if (params?.page) query.set('page', String(params.page));
    if (params?.pageSize) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    return this.request<NotificationsFeedData>(`/api/v1/notifications${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
  }

  public markNotificationRead(notificationId: string): Promise<{ updated: boolean }> {
    return this.request<{ updated: boolean }>(
      `/api/v1/notifications/${encodeURIComponent(notificationId)}/read`,
      { method: 'PATCH' },
    );
  }

  public markAllNotificationsRead(): Promise<{ updatedCount: number }> {
    return this.request<{ updatedCount: number }>('/api/v1/notifications/read-all', {
      method: 'POST',
    });
  }

  public classifyWithAi(input: {
    complaintId?: string;
    title: string;
    description: string;
    ward?: string | null;
    address?: string | null;
    hasAttachments?: boolean;
    persist?: boolean;
  }): Promise<{ classification: AiClassificationResult }> {
    const validated = aiClassifyRequestSchema.parse(input);
    return this.request<{ classification: AiClassificationResult }>('/api/v1/ai/classify', {
      method: 'POST',
      body: JSON.stringify(validated),
    });
  }

  public recommendPriorityWithAi(input: {
    complaintId?: string;
    title?: string;
    description?: string;
    category?: DepartmentCategory;
    affectedPeopleEstimate?: number | null;
    ward?: string | null;
    address?: string | null;
    persist?: boolean;
  }): Promise<{ recommendation: AiPriorityResult }> {
    const validated = aiPriorityRequestSchema.parse(input);
    return this.request<{ recommendation: AiPriorityResult }>('/api/v1/ai/priority', {
      method: 'POST',
      body: JSON.stringify(validated),
    });
  }

  public checkAiDuplicates(input: {
    complaintId?: string;
    title?: string;
    description?: string;
    category?: DepartmentCategory;
    ward?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    threshold?: number;
    limit?: number;
    persistCandidates?: boolean;
  }): Promise<{
    candidates: SemanticDuplicateMatch[];
    embeddingModel: string;
    threshold: number;
  }> {
    const validated = aiDuplicatesRequestSchema.parse(input);
    return this.request('/api/v1/ai/duplicates', {
      method: 'POST',
      body: JSON.stringify(validated),
    });
  }

  public findRelatedComplaints(input: {
    complaintId: string;
    threshold?: number;
    limit?: number;
  }): Promise<{
    related: SemanticDuplicateMatch[];
    embeddingModel: string;
    threshold: number;
  }> {
    const validated = aiRelatedRequestSchema.parse(input);
    return this.request('/api/v1/ai/related', {
      method: 'POST',
      body: JSON.stringify(validated),
    });
  }

  public getComplaintAiInsights(complaintId: string): Promise<{
    recommendations: AiRecommendationRecord[];
    embeddingStatus: ComplaintEmbeddingStatus | null;
    relationships: ComplaintRelationshipRecord[];
    aiStatus: AiGovernanceOverview['aiStatus'];
  }> {
    const query = new URLSearchParams({ complaintId });
    return this.request(`/api/v1/ai/recommendations?${query.toString()}`, { method: 'GET' });
  }

  public listAiRecommendations(params?: {
    recommendationType?: AiRecommendationType | 'all';
    reviewStatus?: AiReviewStatus | 'all';
    status?: AiProcessingStatus | 'all';
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<AiRecommendationRecord>> {
    const query = new URLSearchParams();
    if (params?.recommendationType) query.set('recommendationType', params.recommendationType);
    if (params?.reviewStatus) query.set('reviewStatus', params.reviewStatus);
    if (params?.status) query.set('status', params.status);
    if (params?.page) query.set('page', String(params.page));
    if (params?.pageSize) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    return this.request(`/api/v1/ai/recommendations${qs ? `?${qs}` : ''}`, { method: 'GET' });
  }

  public getAiGovernanceOverview(): Promise<AiGovernanceOverview> {
    return this.request<AiGovernanceOverview>('/api/v1/ai/recommendations?overview=true', {
      method: 'GET',
    });
  }

  public reviewAiRecommendation(
    recommendationId: string,
    input: {
      decision: 'accepted' | 'rejected' | 'overridden';
      overrideReason?: string;
      applyPriority?: boolean;
      overridePriority?: ComplaintPriority;
    },
  ): Promise<{ recommendation: AiRecommendationRecord }> {
    const validated = aiRecommendationReviewSchema.parse(input);
    return this.request<{ recommendation: AiRecommendationRecord }>(
      `/api/v1/ai/recommendations/${encodeURIComponent(recommendationId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify(validated),
      },
    );
  }

  public regenerateAiRecommendation(
    recommendationId: string,
    input?: { refreshEmbedding?: boolean },
  ): Promise<{
    recommendation: AiRecommendationRecord;
    embeddingStatus?: string;
  }> {
    const validated = aiRecommendationRegenerateSchema.parse(input ?? {});
    return this.request(
      `/api/v1/ai/recommendations/${encodeURIComponent(recommendationId)}/regenerate`,
      {
        method: 'POST',
        body: JSON.stringify(validated),
      },
    );
  }

  public upsertComplaintRelationship(input: {
    sourceComplaintId: string;
    targetComplaintId: string;
    relationshipKind: ComplaintRelationshipKind;
    reviewStatus?: 'accepted' | 'rejected' | 'overridden';
    reviewNotes?: string;
  }): Promise<{ relationship: ComplaintRelationshipRecord }> {
    const validated = aiRelationshipUpsertSchema.parse(input);
    return this.request('/api/v1/ai/relationships', {
      method: 'POST',
      body: JSON.stringify(validated),
    });
  }
}

export function createApiClient(config: CivicLensApiClientConfig): CivicLensApiClient {
  return new CivicLensApiClient(config);
}
