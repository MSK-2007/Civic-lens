import { describe, expect, it } from 'vitest';
import {
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  DEPARTMENT_CATEGORIES,
  DEPARTMENT_SLUGS,
  USER_ROLES,
} from '@civiclens/types';
import {
  complaintSchema,
  createComplaintInputSchema,
  departmentSchema,
  priorityAssessmentSchema,
  assignmentSchema,
  attachmentSchema,
  statusHistorySchema,
  duplicateCandidateSchema,
  issueRelationshipSchema,
  updateProfileInputSchema,
  userSchema,
} from '@civiclens/validation';
import {
  DEPARTMENT_SEED_DATA,
  getDepartmentByCategory,
  getDepartmentById,
  getDepartmentBySlug,
} from '@civiclens/business-logic';

describe('Shared Domain Types & Seed Data', () => {
  it('defines all three authorization roles', () => {
    expect(USER_ROLES).toEqual(['citizen', 'department_officer', 'administrator']);
  });

  it('defines all six department categories and slugs', () => {
    expect(DEPARTMENT_CATEGORIES).toHaveLength(6);
    expect(DEPARTMENT_SLUGS).toEqual([
      'roads',
      'waste',
      'water',
      'electricity',
      'environment',
      'traffic',
    ]);
  });

  it('defines all seven complaint statuses and four priority levels', () => {
    expect(COMPLAINT_STATUSES).toEqual([
      'Reported',
      'Under Review',
      'Assigned',
      'In Progress',
      'Awaiting External Action',
      'Resolved',
      'Reopened',
    ]);
    expect(COMPLAINT_PRIORITIES).toEqual(['Critical', 'High', 'Medium', 'Low']);
  });

  it('provides valid, unique seed data for all 6 departments', () => {
    expect(DEPARTMENT_SEED_DATA).toHaveLength(6);
    const ids = new Set(DEPARTMENT_SEED_DATA.map((d) => d.id));
    const categories = new Set(DEPARTMENT_SEED_DATA.map((d) => d.category));
    const slugs = new Set(DEPARTMENT_SEED_DATA.map((d) => d.slug));
    const codes = new Set(DEPARTMENT_SEED_DATA.map((d) => d.code));

    expect(ids.size).toBe(6);
    expect(categories.size).toBe(6);
    expect(slugs.size).toBe(6);
    expect(codes.size).toBe(6);

    const now = new Date().toISOString();
    for (const dept of DEPARTMENT_SEED_DATA) {
      const parsed = departmentSchema.safeParse({
        ...dept,
        createdAt: now,
        updatedAt: now,
      });
      expect(parsed.success).toBe(true);
    }

    expect(getDepartmentBySlug('roads')?.code).toBe('ROADS');
    expect(getDepartmentByCategory('water_drainage')?.slug).toBe('water');
    expect(getDepartmentById('10000000-0000-4000-8000-000000000006')?.slug).toBe('traffic');
  });
});

describe('Zod Domain Validation', () => {
  const uuid1 = '11111111-1111-4111-8111-111111111111';
  const uuid2 = '22222222-2222-4222-8222-222222222222';
  const uuid3 = '10000000-0000-4000-8000-000000000001';
  const now = '2026-12-08T10:00:00.000Z';

  it('validates user profiles and blocks privilege escalation fields in self-service updates', () => {
    const validUser = userSchema.safeParse({
      id: uuid1,
      email: 'citizen@civiclens.org',
      fullName: 'Aarav Sharma',
      phone: '+919876543210',
      avatarUrl: null,
      role: 'citizen',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    expect(validUser.success).toBe(true);

    const escalationAttempt = updateProfileInputSchema.safeParse({
      fullName: 'Aarav Sharma',
      role: 'administrator',
    });
    expect(escalationAttempt.success).toBe(false);

    const validSelfUpdate = updateProfileInputSchema.safeParse({
      fullName: 'Aarav S.',
      phone: null,
    });
    expect(validSelfUpdate.success).toBe(true);
  });

  it('validates complaint, assessment, assignment, attachment, history, duplicate, and relationship schemas', () => {
    expect(
      createComplaintInputSchema.safeParse({
        category: 'roads_infrastructure',
        title: 'Large pothole near Main Market junction',
        description:
          'Deep water-filled pothole causing two-wheeler skids near the Main Market traffic light.',
        location: {
          latitude: 28.6139,
          longitude: 77.209,
          address: 'Main Market Junction, Ward 14',
          ward: 'Ward 14',
        },
      }).success,
    ).toBe(true);

    expect(
      complaintSchema.safeParse({
        id: uuid1,
        referenceNumber: 'CL-2026-000001',
        reporterId: uuid2,
        departmentId: uuid3,
        category: 'roads_infrastructure',
        title: 'Large pothole near Main Market junction',
        description:
          'Deep water-filled pothole causing two-wheeler skids near the Main Market traffic light.',
        status: 'Reported',
        priority: 'High',
        location: { latitude: 28.6139, longitude: 77.209, address: null, ward: null },
        createdAt: now,
        updatedAt: now,
        resolvedAt: null,
      }).success,
    ).toBe(true);

    expect(
      priorityAssessmentSchema.safeParse({
        id: uuid1,
        complaintId: uuid2,
        priority: 'High',
        score: 78,
        confidence: 0.87,
        source: 'ai',
        rationale: 'Arterial road obstruction near pedestrian crossing.',
        factors: { safety: 0.9, trafficImpact: 0.7 },
        assessedBy: null,
        createdAt: now,
      }).success,
    ).toBe(true);

    expect(
      assignmentSchema.safeParse({
        id: uuid1,
        complaintId: uuid2,
        departmentId: uuid3,
        assigneeId: uuid2,
        assignedBy: uuid1,
        notes: 'Dispatched field inspector',
        isActive: true,
        assignedAt: now,
        unassignedAt: null,
      }).success,
    ).toBe(true);

    expect(
      attachmentSchema.safeParse({
        id: uuid1,
        complaintId: uuid2,
        uploadedBy: uuid2,
        storageBucket: 'complaint-evidence',
        storagePath: `${uuid2}/photo-1.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: 245760,
        caption: 'Junction pothole photo',
        createdAt: now,
      }).success,
    ).toBe(true);

    expect(
      statusHistorySchema.safeParse({
        id: uuid1,
        complaintId: uuid2,
        fromStatus: 'Reported',
        toStatus: 'Under Review',
        changedBy: uuid1,
        reason: 'Triage initiated',
        createdAt: now,
      }).success,
    ).toBe(true);

    expect(
      duplicateCandidateSchema.safeParse({
        id: uuid1,
        sourceComplaintId: uuid1,
        candidateComplaintId: uuid2,
        similarityScore: 0.91,
        detectionMethod: 'embedding',
        status: 'pending',
        reviewedBy: null,
        createdAt: now,
        updatedAt: now,
      }).success,
    ).toBe(true);

    expect(
      issueRelationshipSchema.safeParse({
        id: uuid1,
        sourceComplaintId: uuid1,
        targetComplaintId: uuid2,
        relationshipType: 'related_to',
        createdBy: uuid1,
        notes: null,
        createdAt: now,
      }).success,
    ).toBe(true);
  });
});
