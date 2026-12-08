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
] as const;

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
}

export interface ComplaintListItem {
  complaint: Complaint;
  department: Pick<Department, 'id' | 'name' | 'code' | 'slug' | 'category' | 'slaTargetHours'>;
  reporterName: string;
  currentAssigneeName: string | null;
  attachmentCount: number;
  isSlaOverdue: boolean;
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
  canUploadAttachment: boolean;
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
