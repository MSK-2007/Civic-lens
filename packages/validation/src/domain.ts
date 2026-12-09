import { z } from 'zod';
import {
  USER_ROLES,
  DEPARTMENT_CATEGORIES,
  DEPARTMENT_SLUGS,
  COMPLAINT_STATUSES,
  COMPLAINT_PRIORITIES,
  NOTIFICATION_TYPES,
  ISSUE_RELATIONSHIP_TYPES,
  ASSESSMENT_SOURCES,
  SLA_STATES,
} from '@civiclens/types';

export const COMPLAINT_ATTACHMENTS_BUCKET = 'complaint-attachments';
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_COMPLAINT = 5;
export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const uuidSchema = z.string().uuid();
export const isoDateTimeSchema = z.string().datetime({ offset: true });

export const userRoleSchema = z.enum(USER_ROLES);

export const userSchema = z.object({
  id: uuidSchema,
  email: z.string().email(),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(20).nullable(),
  avatarUrl: z.string().url().nullable(),
  role: userRoleSchema,
  isActive: z.boolean(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

/**
 * Self-service profile update schema.
 * Intentionally omits `role` and `isActive` so citizens cannot escalate privileges.
 */
export const updateProfileInputSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().min(7).max(20).nullable().optional(),
    avatarUrl: z.string().url().nullable().optional(),
  })
  .strict();

export const departmentCategorySchema = z.enum(DEPARTMENT_CATEGORIES);
export const departmentSlugSchema = z.enum(DEPARTMENT_SLUGS);

export const departmentSchema = z.object({
  id: uuidSchema,
  category: departmentCategorySchema,
  slug: departmentSlugSchema,
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(16),
  description: z.string().trim().min(10).max(500),
  slaTargetHours: z.number().int().positive().max(720),
  isActive: z.boolean(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const passwordPolicySchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password must not exceed 128 characters.')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must include at least one number.')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character.');

export const optionalPhoneSchema = z
  .union([
    z
      .string()
      .trim()
      .regex(/^\+?[0-9\s\-()]{7,20}$/, 'Phone number must be 7-20 valid digits/characters.'),
    z.literal(''),
    z.null(),
  ])
  .optional()
  .transform((val) => {
    if (val === undefined || val === null || val === '') return null;
    return val;
  });

export const userDepartmentSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  departmentId: uuidSchema,
  isPrimary: z.boolean(),
  isActive: z.boolean().default(true),
  assignedBy: uuidSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const complaintStatusSchema = z.enum(COMPLAINT_STATUSES);
export const complaintPrioritySchema = z.enum(COMPLAINT_PRIORITIES);
export const notificationTypeSchema = z.enum(NOTIFICATION_TYPES);
export const issueRelationshipTypeSchema = z.enum(ISSUE_RELATIONSHIP_TYPES);
export const assessmentSourceSchema = z.enum(ASSESSMENT_SOURCES);
export const slaStateSchema = z.enum(SLA_STATES);

export const geoLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  address: z.string().trim().max(300).nullable(),
  ward: z.string().trim().max(100).nullable(),
});

export const complaintSchema = z.object({
  id: uuidSchema,
  referenceNumber: z.string().regex(/^CL-\d{4}-\d{6,}$/),
  reporterId: uuidSchema,
  departmentId: uuidSchema,
  category: departmentCategorySchema,
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().min(15).max(4000),
  status: complaintStatusSchema,
  priority: complaintPrioritySchema,
  location: geoLocationSchema,
  currentAssigneeId: uuidSchema.nullable().optional(),
  slaDueAt: isoDateTimeSchema.optional(),
  escalatedAt: isoDateTimeSchema.nullable().optional(),
  escalationLevel: z.number().int().min(0).max(5).optional(),
  escalationReason: z.string().trim().max(1000).nullable().optional(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  resolvedAt: isoDateTimeSchema.nullable(),
});

export const createComplaintInputSchema = z
  .object({
    category: departmentCategorySchema,
    title: z.string().trim().min(5).max(160),
    description: z.string().trim().min(15).max(4000),
    location: geoLocationSchema,
  })
  .strict();

export const priorityAssessmentSchema = z.object({
  id: uuidSchema,
  complaintId: uuidSchema,
  priority: complaintPrioritySchema,
  score: z.number().min(0).max(100),
  confidence: z.number().min(0).max(1),
  source: assessmentSourceSchema,
  rationale: z.string().trim().min(5).max(2000),
  factors: z.record(z.string(), z.number()),
  assessedBy: uuidSchema.nullable(),
  createdAt: isoDateTimeSchema,
});

export const assignmentSchema = z.object({
  id: uuidSchema,
  complaintId: uuidSchema,
  departmentId: uuidSchema,
  assigneeId: uuidSchema,
  assignedBy: uuidSchema,
  notes: z.string().trim().max(1000).nullable(),
  isActive: z.boolean(),
  assignedAt: isoDateTimeSchema,
  unassignedAt: isoDateTimeSchema.nullable(),
});

export const attachmentSchema = z.object({
  id: uuidSchema,
  complaintId: uuidSchema,
  uploadedBy: uuidSchema,
  storageBucket: z.string().trim().min(1).max(100),
  storagePath: z.string().trim().min(1).max(500),
  originalFilename: z.string().trim().min(1).max(255).optional(),
  mimeType: z.string().trim().min(3).max(120),
  sizeBytes: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
  caption: z.string().trim().max(300).nullable(),
  createdAt: isoDateTimeSchema,
});

export const statusHistorySchema = z.object({
  id: uuidSchema,
  complaintId: uuidSchema,
  fromStatus: complaintStatusSchema.nullable(),
  toStatus: complaintStatusSchema,
  changedBy: uuidSchema,
  reason: z.string().trim().max(1000).nullable(),
  createdAt: isoDateTimeSchema,
});

export const duplicateCandidateSchema = z.object({
  id: uuidSchema,
  sourceComplaintId: uuidSchema,
  candidateComplaintId: uuidSchema,
  similarityScore: z.number().min(0).max(1),
  detectionMethod: z.enum(['embedding', 'geospatial', 'manual']),
  status: z.enum(['pending', 'confirmed', 'dismissed']),
  reviewedBy: uuidSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const issueRelationshipSchema = z.object({
  id: uuidSchema,
  sourceComplaintId: uuidSchema,
  targetComplaintId: uuidSchema,
  relationshipType: issueRelationshipTypeSchema,
  createdBy: uuidSchema,
  notes: z.string().trim().max(1000).nullable(),
  createdAt: isoDateTimeSchema,
});

export const loginInputSchema = z
  .object({
    email: z.string().trim().email('Please enter a valid email address.'),
    password: z.string().min(1, 'Password is required.').max(128),
  })
  .strict();

export const registerInputSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
    email: z.string().trim().email('Please enter a valid email address.'),
    password: passwordPolicySchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    phone: optionalPhoneSchema,
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the Terms of Service and Privacy Policy.' }),
    }),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const forgotPasswordInputSchema = z
  .object({
    email: z.string().trim().email('Please enter a valid email address.'),
  })
  .strict();

export const resetPasswordInputSchema = z
  .object({
    password: passwordPolicySchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const resendVerificationInputSchema = z
  .object({
    email: z.string().trim().email('Please enter a valid email address.'),
  })
  .strict();

export const adminUsersQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  role: z
    .union([userRoleSchema, z.literal('all')])
    .optional()
    .default('all'),
  status: z.enum(['all', 'active', 'suspended']).optional().default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminUpdateUserRoleSchema = z
  .object({
    role: userRoleSchema,
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .strict();

export const adminUpdateUserStatusSchema = z
  .object({
    isActive: z.boolean(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const adminAssignDepartmentSchema = z
  .object({
    userId: uuidSchema,
    departmentId: uuidSchema,
    isPrimary: z.boolean().default(true),
    promoteToOfficerIfCitizen: z.boolean().default(true),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const adminUpdateAssignmentStatusSchema = z
  .object({
    isActive: z.boolean(),
    isPrimary: z.boolean().optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const complaintSortFieldSchema = z.enum([
  'createdAt',
  'updatedAt',
  'priority',
  'slaDueAt',
  'status',
]);

export const sortOrderSchema = z.enum(['asc', 'desc']);

export const complaintListQuerySchema = z.object({
  search: z.string().trim().max(160).optional().default(''),
  scope: z.enum(['auto', 'mine', 'department', 'all']).optional().default('auto'),
  status: z
    .union([complaintStatusSchema, z.literal('all')])
    .optional()
    .default('all'),
  priority: z
    .union([complaintPrioritySchema, z.literal('all')])
    .optional()
    .default('all'),
  departmentId: uuidSchema.optional(),
  category: departmentCategorySchema.optional(),
  slaStatus: z
    .union([slaStateSchema, z.literal('all')])
    .optional()
    .default('all'),
  escalatedOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  assignedToMe: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  unassignedOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  dateFrom: isoDateTimeSchema.optional(),
  dateTo: isoDateTimeSchema.optional(),
  sortBy: complaintSortFieldSchema.optional().default('createdAt'),
  sortOrder: sortOrderSchema.optional().default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(15),
});

export const updateComplaintStatusInputSchema = z
  .object({
    toStatus: complaintStatusSchema,
    reason: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      (data.toStatus === 'Reopened' || data.toStatus === 'Awaiting External Action') &&
      (!data.reason || data.reason.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: `A reason of at least 5 characters is required when setting status to ${data.toStatus}.`,
      });
    }
  });

export const assignComplaintInputSchema = z
  .object({
    assigneeId: uuidSchema,
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export const complaintEscalateInputSchema = z
  .object({
    priority: complaintPrioritySchema.optional(),
    reason: z
      .string()
      .trim()
      .min(10, 'Escalation reason must be at least 10 characters.')
      .max(1000, 'Escalation reason must not exceed 1000 characters.'),
  })
  .strict();

export const batchAssignInputSchema = z
  .object({
    complaintIds: z
      .array(uuidSchema)
      .min(1, 'Select at least one complaint to assign.')
      .max(20, 'Batch assignment is limited to 20 complaints at a time.')
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Duplicate complaint IDs are not permitted in batch assignment.',
      }),
    assigneeId: uuidSchema,
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export const operationsScopeQuerySchema = z.object({
  departmentId: uuidSchema.optional(),
});

export const operationsExportQuerySchema = complaintListQuerySchema
  .omit({ page: true, pageSize: true })
  .extend({
    limit: z.coerce.number().int().min(1).max(1000).optional().default(1000),
  });

export const adminAuditLogsQuerySchema = z.object({
  action: z.string().trim().min(1).max(80).optional(),
  actorId: uuidSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const allowedAttachmentMimeTypeSchema = z.enum(ALLOWED_ATTACHMENT_MIME_TYPES);

export const attachmentUploadIntentSchema = z
  .object({
    filename: z.string().trim().min(1, 'Filename is required.').max(255),
    mimeType: allowedAttachmentMimeTypeSchema,
    sizeBytes: z
      .number()
      .int()
      .positive('Attachment file cannot be empty.')
      .max(MAX_ATTACHMENT_BYTES, 'Attachment exceeds the 25 MiB limit.'),
    caption: z.string().trim().max(300).optional(),
  })
  .strict();

export const CANONICAL_COMPLAINT_STORAGE_PATH_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[^/\\\r\n]+$/i;

export const complaintStoragePathSchema = z
  .string()
  .trim()
  .min(75)
  .max(500)
  .regex(
    CANONICAL_COMPLAINT_STORAGE_PATH_REGEX,
    'Storage path must match <department_uuid>/<complaint_uuid>/<filename> with exactly two folder segments.',
  );

export const finalizeAttachmentInputSchema = z
  .object({
    attachmentId: uuidSchema,
    storagePath: complaintStoragePathSchema,
    originalFilename: z.string().trim().min(1).max(255),
    mimeType: allowedAttachmentMimeTypeSchema,
    sizeBytes: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
    caption: z.string().trim().max(300).nullable().optional(),
  })
  .strict();

export const abandonedAttachmentCleanupSchema = z
  .object({
    storagePath: complaintStoragePathSchema,
  })
  .strict();

export const notificationsQuerySchema = z.object({
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export const aiRecommendationTypeSchema = z.enum([
  'classification',
  'priority',
  'duplicate_review',
]);
export const aiReviewStatusSchema = z.enum(['pending', 'accepted', 'rejected', 'overridden']);
export const aiProcessingStatusSchema = z.enum(['ready', 'pending', 'failed']);
export const complaintRelationshipKindSchema = z.enum([
  'potential_duplicate',
  'related_incident',
  'similar_issue',
  'uncertain',
]);

export const aiClassifyRequestSchema = z
  .object({
    complaintId: uuidSchema.optional(),
    title: z.string().trim().min(5, 'Title must be at least 5 characters.').max(160),
    description: z.string().trim().min(15, 'Description must be at least 15 characters.').max(4000),
    ward: z.string().trim().max(100).nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    hasAttachments: z.boolean().optional().default(false),
    persist: z.boolean().optional().default(false),
  })
  .strict();

export const aiPriorityRequestSchema = z
  .object({
    complaintId: uuidSchema.optional(),
    title: z.string().trim().min(5).max(160).optional(),
    description: z.string().trim().min(15).max(4000).optional(),
    category: departmentCategorySchema.optional(),
    affectedPeopleEstimate: z.number().int().min(1).max(1000000).nullable().optional(),
    ward: z.string().trim().max(100).nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    persist: z.boolean().optional().default(false),
  })
  .strict()
  .refine(
    (data) => Boolean(data.complaintId || (data.title && data.description)),
    'Either complaintId or title + description is required.',
  );

export const aiDuplicatesRequestSchema = z
  .object({
    complaintId: uuidSchema.optional(),
    title: z.string().trim().min(5).max(160).optional(),
    description: z.string().trim().min(15).max(4000).optional(),
    category: departmentCategorySchema.optional(),
    ward: z.string().trim().max(100).nullable().optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    threshold: z.number().min(0.6).max(0.95).optional().default(0.74),
    limit: z.number().int().min(1).max(12).optional().default(6),
    persistCandidates: z.boolean().optional().default(false),
  })
  .strict()
  .refine(
    (data) => Boolean(data.complaintId || (data.title && data.description)),
    'Either complaintId or title + description is required.',
  );

export const aiRelatedRequestSchema = z
  .object({
    complaintId: uuidSchema,
    threshold: z.number().min(0.58).max(0.95).optional().default(0.64),
    limit: z.number().int().min(1).max(15).optional().default(8),
  })
  .strict();

export const aiRecommendationListQuerySchema = z.object({
  complaintId: uuidSchema.optional(),
  recommendationType: z
    .union([aiRecommendationTypeSchema, z.literal('all')])
    .optional()
    .default('all'),
  reviewStatus: z
    .union([aiReviewStatusSchema, z.literal('all')])
    .optional()
    .default('all'),
  status: z
    .union([aiProcessingStatusSchema, z.literal('all')])
    .optional()
    .default('all'),
  overview: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export const aiRecommendationReviewSchema = z
  .object({
    decision: z.enum(['accepted', 'rejected', 'overridden']),
    overrideReason: z.string().trim().max(1000).optional(),
    applyPriority: z.boolean().optional().default(false),
    overridePriority: complaintPrioritySchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.decision === 'accepted' ||
      Boolean(data.overrideReason && data.overrideReason.trim().length >= 5),
    {
      message: 'A reason of at least 5 characters is required when rejecting or overriding AI.',
      path: ['overrideReason'],
    },
  );

export const aiRecommendationRegenerateSchema = z
  .object({
    refreshEmbedding: z.boolean().optional().default(true),
  })
  .strict();

export const aiRelationshipUpsertSchema = z
  .object({
    sourceComplaintId: uuidSchema,
    targetComplaintId: uuidSchema,
    relationshipKind: complaintRelationshipKindSchema,
    reviewStatus: z.enum(['accepted', 'rejected', 'overridden']).default('accepted'),
    reviewNotes: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine((d) => d.sourceComplaintId !== d.targetComplaintId, {
    message: 'Source and target complaints must be distinct.',
  });
