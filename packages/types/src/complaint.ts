import type { Department, DepartmentCategory } from './department.js';

export const COMPLAINT_STATUSES = [
  'Reported',
  'Under Review',
  'Assigned',
  'In Progress',
  'Awaiting External Action',
  'Resolved',
  'Reopened',
] as const;

export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const COMPLAINT_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'] as const;

export type ComplaintPriority = (typeof COMPLAINT_PRIORITIES)[number];

export const NOTIFICATION_TYPES = [
  'complaint_submitted',
  'complaint_assigned',
  'complaint_status_changed',
  'complaint_reopened',
  'complaint_escalated',
] as const;

export const SLA_STATES = [
  'on_track',
  'at_risk',
  'breached',
  'resolved_within_sla',
  'resolved_after_sla',
] as const;

export type SlaState = (typeof SLA_STATES)[number];

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const ISSUE_RELATIONSHIP_TYPES = [
  'duplicate_of',
  'related_to',
  'blocks',
  'caused_by',
] as const;

export type IssueRelationshipType = (typeof ISSUE_RELATIONSHIP_TYPES)[number];

export const ASSESSMENT_SOURCES = ['ai', 'human', 'hybrid'] as const;

export type AssessmentSource = (typeof ASSESSMENT_SOURCES)[number];

export interface GeoLocation {
  latitude: number;
  longitude: number;
  address: string | null;
  ward: string | null;
}

export interface Complaint {
  id: string;
  referenceNumber: string;
  reporterId: string;
  departmentId: string;
  category: DepartmentCategory;
  title: string;
  description: string;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  location: GeoLocation;
  currentAssigneeId?: string | null;
  slaDueAt?: string;
  escalatedAt?: string | null;
  escalationLevel?: number;
  escalationReason?: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface PriorityAssessment {
  id: string;
  complaintId: string;
  priority: ComplaintPriority;
  score: number;
  confidence: number;
  source: AssessmentSource;
  rationale: string;
  factors: Record<string, number>;
  assessedBy: string | null;
  createdAt: string;
}

export interface Assignment {
  id: string;
  complaintId: string;
  departmentId: string;
  assigneeId: string;
  assignedBy: string;
  notes: string | null;
  isActive: boolean;
  assignedAt: string;
  unassignedAt: string | null;
}

export interface Attachment {
  id: string;
  complaintId: string;
  uploadedBy: string;
  storageBucket: string;
  storagePath: string;
  originalFilename?: string;
  mimeType: string;
  sizeBytes: number;
  caption: string | null;
  createdAt: string;
}

export interface AttachmentWithUrl extends Attachment {
  originalFilename: string;
  signedDownloadUrl: string | null;
  uploadedByName: string | null;
}

export interface StatusHistory {
  id: string;
  complaintId: string;
  fromStatus: ComplaintStatus | null;
  toStatus: ComplaintStatus;
  changedBy: string;
  reason: string | null;
  createdAt: string;
}

export interface StatusHistoryEntry extends StatusHistory {
  changedByName: string;
  changedByRole: string;
  metadata?: Record<string, unknown>;
}

export interface AssignmentDetail extends Assignment {
  assigneeName: string;
  assigneeEmail: string;
  assignedByName: string;
}

export interface AssignableOfficerSummary {
  userId: string;
  fullName: string;
  email: string;
  isPrimary: boolean;
  role: 'department_officer' | 'administrator';
  activeCount?: number;
  overdueCount?: number;
}

export interface ComplaintListItem {
  complaint: Complaint;
  department: Pick<Department, 'id' | 'name' | 'code' | 'slug' | 'category' | 'slaTargetHours'>;
  reporterName: string;
  currentAssigneeName: string | null;
  attachmentCount: number;
  isSlaOverdue: boolean;
  slaState?: SlaState;
}

export interface ComplaintDetail {
  complaint: Complaint;
  department: Department;
  reporter: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  };
  activeAssignment: AssignmentDetail | null;
  assignmentHistory: AssignmentDetail[];
  attachments: AttachmentWithUrl[];
  statusHistory: StatusHistoryEntry[];
  assignableOfficers: AssignableOfficerSummary[];
  allowedNextStatuses: ComplaintStatus[];
  canAssign: boolean;
  canEscalate?: boolean;
  canUploadAttachment: boolean;
  slaState?: SlaState;
}

export interface DepartmentOperationalMetric {
  departmentId: string;
  code: string;
  name: string;
  slug: string;
  slaTargetHours: number;
  total: number;
  open: number;
  unassigned: number;
  onTrack: number;
  atRisk: number;
  breached: number;
  escalated: number;
  resolvedWithinSla: number;
  resolvedAfterSla: number;
}

export interface CommandOperationalMetrics {
  generatedAt: string;
  scopedDepartmentId: string | null;
  total: number;
  open: number;
  unassigned: number;
  onTrack: number;
  atRisk: number;
  breached: number;
  escalated: number;
  resolvedWithinSla: number;
  resolvedAfterSla: number;
  byStatus: Record<ComplaintStatus, number>;
  byPriority: Record<ComplaintPriority, number>;
  byDepartment: DepartmentOperationalMetric[];
}

export interface OfficerWorkloadSummary {
  userId: string;
  fullName: string;
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  isPrimary: boolean;
  activeCount: number;
  overdueCount: number;
  resolved30dCount: number;
}

export interface BatchAssignResult {
  assignments: AssignmentDetail[];
  count: number;
}

export interface Notification {
  id: string;
  recipientId: string;
  complaintId: string | null;
  type: NotificationType;
  title: string;
  body: string;
  metadata: Record<string, unknown>;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsFeedData {
  items: Notification[];
  unreadCount: number;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface DuplicateCandidate {
  id: string;
  sourceComplaintId: string;
  candidateComplaintId: string;
  similarityScore: number;
  detectionMethod: 'embedding' | 'geospatial' | 'manual';
  status: 'pending' | 'confirmed' | 'dismissed';
  reviewedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IssueRelationship {
  id: string;
  sourceComplaintId: string;
  targetComplaintId: string;
  relationshipType: IssueRelationshipType;
  createdBy: string;
  notes: string | null;
  createdAt: string;
}

export const AI_RECOMMENDATION_TYPES = ['classification', 'priority', 'duplicate_review'] as const;
export type AiRecommendationType = (typeof AI_RECOMMENDATION_TYPES)[number];

export const AI_REVIEW_STATUSES = ['pending', 'accepted', 'rejected', 'overridden'] as const;
export type AiReviewStatus = (typeof AI_REVIEW_STATUSES)[number];

export const AI_PROCESSING_STATUSES = ['ready', 'pending', 'failed'] as const;
export type AiProcessingStatus = (typeof AI_PROCESSING_STATUSES)[number];

export const COMPLAINT_RELATIONSHIP_TYPES = [
  'potential_duplicate',
  'related_incident',
  'similar_issue',
  'uncertain',
] as const;
export type ComplaintRelationshipKind = (typeof COMPLAINT_RELATIONSHIP_TYPES)[number];

export type AiConfidenceLabel = 'high' | 'moderate' | 'low';

export interface AiClassificationResult {
  recommendationId?: string;
  suggestedCategory: DepartmentCategory;
  suggestedDepartmentId: string;
  suggestedDepartmentCode: string;
  suggestedDepartmentName: string;
  suggestedPriority: ComplaintPriority;
  priorityScore: number;
  confidence: number;
  confidenceLabel: AiConfidenceLabel;
  confidenceNote: string;
  explanation: string;
  keywords: string[];
  urgencySignals: string[];
  requiresHumanReview: boolean;
  promptInjectionDetected?: boolean;
  modelId: string;
  generatedAt: string;
  isAdvisoryOnly: true;
}

export interface AiPriorityResult {
  recommendationId?: string;
  suggestedPriority: ComplaintPriority;
  priorityScore: number;
  confidence: number;
  confidenceLabel: AiConfidenceLabel;
  confidenceNote: string;
  explanation: string;
  supportingEvidence: string[];
  requiresHumanReview: boolean;
  promptInjectionDetected?: boolean;
  modelId: string;
  generatedAt: string;
  isAdvisoryOnly: true;
}

export interface SemanticDuplicateMatch {
  complaintId: string;
  referenceNumber: string;
  title: string;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  category: DepartmentCategory;
  ward: string | null;
  createdAt: string;
  similarityScore: number;
  distanceMeters: number | null;
  relationshipKind: ComplaintRelationshipKind;
  explanation: string;
  canOpenComplaint: boolean;
  detailHref: string | null;
}

export interface AiRecommendationRecord {
  id: string;
  complaintId: string;
  complaintReferenceNumber?: string;
  complaintTitle?: string;
  departmentId?: string;
  recommendationType: AiRecommendationType;
  modelIdentifier: string;
  promptVersion: string;
  status: AiProcessingStatus;
  suggestedCategory: DepartmentCategory | null;
  suggestedDepartmentId: string | null;
  suggestedPriority: ComplaintPriority | null;
  priorityScore: number | null;
  confidence: number | null;
  confidenceLabel: AiConfidenceLabel | null;
  explanation: string;
  supportingEvidence: string[];
  keywords: string[];
  requiresHumanReview: boolean;
  reviewStatus: AiReviewStatus;
  reviewedBy: string | null;
  reviewedByName?: string | null;
  reviewedAt: string | null;
  overrideReason: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintEmbeddingStatus {
  complaintId: string;
  embeddingModel: string;
  embeddingVersion: string;
  dimensions: number;
  status: AiProcessingStatus;
  attemptCount: number;
  lastError: string | null;
  generatedAt: string;
  updatedAt: string;
}

export interface ComplaintRelationshipRecord {
  id: string;
  sourceComplaintId: string;
  targetComplaintId: string;
  targetReferenceNumber?: string;
  targetTitle?: string;
  targetStatus?: ComplaintStatus;
  targetDepartmentCode?: string;
  relationshipKind: ComplaintRelationshipKind;
  similarityScore: number | null;
  distanceMeters: number | null;
  explanation: string;
  modelIdentifier: string | null;
  reviewStatus: AiReviewStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  createdAt: string;
}

export interface AiGovernanceOverview {
  generatedAt: string;
  aiStatus: {
    configured: boolean;
    model: string;
    embeddingModel: string;
    embeddingDimensions: number;
    embeddingCompatible: boolean;
    message: string;
  };
  recommendations: {
    total: number;
    ready: number;
    failed: number;
    pendingReview: number;
    accepted: number;
    rejected: number;
    overridden: number;
  };
  embeddings: {
    totalEmbeddings: number;
    ready: number;
    pending: number;
    failed: number;
  };
  relationships: {
    totalLinks: number;
    potentialDuplicates: number;
    pendingDuplicateReviews: number;
    acceptedLinks: number;
  };
  recentFailures: Array<{
    complaintId: string;
    referenceNumber: string;
    source: string;
    modelIdentifier: string;
    errorMessage: string;
    updatedAt: string;
  }>;
}
