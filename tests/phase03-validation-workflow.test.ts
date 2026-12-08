import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from '@civiclens/api-client';
import {
  getAllowedNextStatusesForRole,
  isReasonRequiredForTransition,
} from '@civiclens/business-logic';
import {
  abandonedAttachmentCleanupSchema,
  assignComplaintInputSchema,
  attachmentUploadIntentSchema,
  COMPLAINT_ATTACHMENTS_BUCKET,
  complaintListQuerySchema,
  finalizeAttachmentInputSchema,
  MAX_ATTACHMENT_BYTES,
  notificationsQuerySchema,
  updateComplaintStatusInputSchema,
} from '@civiclens/validation';

describe('Phase 03 Validation, Workflow & Migration Security Invariants', () => {
  const uuid1 = '11111111-1111-4111-8111-111111111111';
  const uuid2 = '22222222-2222-4222-8222-222222222222';

  it('enforces role-specific next statuses and mandatory transition reasons', () => {
    expect(getAllowedNextStatusesForRole('citizen', 'Reported')).toEqual([]);
    expect(getAllowedNextStatusesForRole('citizen', 'In Progress')).toEqual([]);
    expect(getAllowedNextStatusesForRole('citizen', 'Resolved')).toEqual(['Reopened']);
    expect(getAllowedNextStatusesForRole('department_officer', 'Reported')).toEqual([
      'Under Review',
      'Assigned',
    ]);
    expect(getAllowedNextStatusesForRole('administrator', 'Resolved')).toEqual(['Reopened']);

    expect(isReasonRequiredForTransition('Reopened')).toBe(true);
    expect(isReasonRequiredForTransition('Awaiting External Action')).toBe(true);
    expect(isReasonRequiredForTransition('In Progress')).toBe(false);

    expect(
      updateComplaintStatusInputSchema.safeParse({ toStatus: 'Reopened', reason: 'ok' }).success,
    ).toBe(false);
    expect(
      updateComplaintStatusInputSchema.safeParse({
        toStatus: 'Reopened',
        reason: 'Pothole reopened after heavy rain washed away patch',
      }).success,
    ).toBe(true);
    expect(
      updateComplaintStatusInputSchema.safeParse({
        toStatus: 'In Progress',
      }).success,
    ).toBe(true);
  });

  it('enforces attachment MIME allowlist, 25 MiB limit, and bounded query pagination', () => {
    expect(
      attachmentUploadIntentSchema.safeParse({
        filename: 'evidence.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 1024 * 500,
      }).success,
    ).toBe(true);

    expect(
      attachmentUploadIntentSchema.safeParse({
        filename: 'script.exe',
        mimeType: 'application/x-msdownload',
        sizeBytes: 2048,
      }).success,
    ).toBe(false);

    expect(
      attachmentUploadIntentSchema.safeParse({
        filename: 'huge.pdf',
        mimeType: 'application/pdf',
        sizeBytes: MAX_ATTACHMENT_BYTES + 1,
      }).success,
    ).toBe(false);

    expect(
      finalizeAttachmentInputSchema.safeParse({
        attachmentId: uuid1,
        storagePath: `10000000-0000-4000-8000-000000000001/${uuid2}/${uuid1}_photo.jpg`,
        originalFilename: 'photo.jpg',
        mimeType: 'image/png',
        sizeBytes: 4096,
      }).success,
    ).toBe(true);

    expect(
      abandonedAttachmentCleanupSchema.safeParse({
        storagePath: `10000000-0000-4000-8000-000000000001/${uuid2}/photo.jpg`,
      }).success,
    ).toBe(true);

    // Rejects malformed UUIDs and incorrect folder depths
    expect(
      finalizeAttachmentInputSchema.safeParse({
        attachmentId: uuid1,
        storagePath: `------------------------------------/${uuid2}/photo.jpg`,
        originalFilename: 'photo.jpg',
        mimeType: 'image/png',
        sizeBytes: 4096,
      }).success,
    ).toBe(false);

    expect(
      finalizeAttachmentInputSchema.safeParse({
        attachmentId: uuid1,
        storagePath: `10000000-0000-4000-8000-000000000001/${uuid2}/nested/photo.jpg`,
        originalFilename: 'photo.jpg',
        mimeType: 'image/png',
        sizeBytes: 4096,
      }).success,
    ).toBe(false);

    expect(
      abandonedAttachmentCleanupSchema.safeParse({
        storagePath: '10000000-0000-4000-8000-000000000001/missing-complaint-folder.jpg',
      }).success,
    ).toBe(false);

    const parsedList = complaintListQuerySchema.safeParse({ page: '2', pageSize: '25' });
    expect(parsedList.success).toBe(true);
    expect(complaintListQuerySchema.safeParse({ pageSize: '500' }).success).toBe(false);
    expect(
      assignComplaintInputSchema.safeParse({ assigneeId: uuid1, notes: 'Dispatch' }).success,
    ).toBe(true);
    expect(notificationsQuerySchema.safeParse({ unreadOnly: 'true', page: '1' }).success).toBe(
      true,
    );
  });

  it('defines idempotent Phase 03 SQL migration with private Storage, RPC locks, and remediated RLS hardening', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase/migrations/20261208000300_phase03_core_complaints.sql',
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');

    expect(sql).toContain('CREATE SEQUENCE IF NOT EXISTS public.complaint_ref_seq');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.create_complaint_with_history');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.assign_complaint_to_officer');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.transition_complaint_status');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.finalize_complaint_attachment');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.cleanup_abandoned_complaint_uploads');
    expect(sql).toContain('FOR UPDATE');

    // Defect #1 remediation: canonical RFC-4122 UUID regex, 2-folder short-circuiting validator, zero inline ::uuid casts in policies
    expect(sql).toContain('^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
    expect(sql).toContain('array_length(v_folders, 1) IS DISTINCT FROM 2');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.can_access_complaint_storage_object');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.can_delete_complaint_storage_object');
    expect(sql).toContain(
      "strpos(substr(p_storage_path, char_length(v_expected_prefix) + 1), '/') > 0",
    );
    expect(sql).not.toContain('^[0-9a-f-]{36}$');

    // Defect #2 remediation: SECURITY INVOKER + current_user check prevents client GUC bypass and blocks direct workflow updates
    expect(sql).toMatch(/protect_complaint_fields_on_update\(\)[\s\S]*SECURITY INVOKER/);
    expect(sql).toContain("current_user NOT IN ('anon', 'authenticated')");
    expect(sql).toContain(
      'IF NEW.status IS DISTINCT FROM OLD.status\n    OR NEW.current_assignee_id IS DISTINCT FROM OLD.current_assignee_id\n    OR NEW.resolved_at IS DISTINCT FROM OLD.resolved_at',
    );

    // Defect #3 remediation: suspended users blocked in notifications RLS (SELECT & UPDATE USING + WITH CHECK)
    const notifPolicySection = sql.slice(sql.indexOf('-- notifications policies'));
    expect(notifPolicySection).toContain('p.is_active = true');

    // Defect #4 remediation: helper search_path and REVOKE/GRANT restrictions
    expect(sql).toMatch(/is_valid_complaint_status_transition[\s\S]*SET search_path = public/);
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.can_view_complaint(uuid) FROM PUBLIC;');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.can_view_complaint(uuid) FROM anon;');
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.can_access_complaint_storage_object(text) FROM anon;',
    );
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.can_delete_complaint_storage_object(text, uuid) FROM anon;',
    );

    expect(sql).toContain(`'${COMPLAINT_ATTACHMENTS_BUCKET}'`);
    expect(sql).toContain('false,\n  26214400');
    expect(sql).toContain('ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications');
    expect(sql).toContain(
      'DROP POLICY IF EXISTS complaints_insert_own_active ON public.complaints',
    );
    expect(sql).toContain(
      'DROP POLICY IF EXISTS complaint_status_history_insert_authorized ON public.complaint_status_history',
    );
  });

  it('serializes Phase 03 API client complaint and notification calls cleanly', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      const data = url.includes('/notifications')
        ? { items: [], unreadCount: 0, page: 1, pageSize: 20, total: 0, totalPages: 1 }
        : { items: [], page: 1, pageSize: 15, total: 0, totalPages: 1 };

      return new Response(
        JSON.stringify({
          success: true,
          data,
          meta: { requestId: 'req-1', timestamp: new Date().toISOString(), version: 'v1' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const client = createApiClient({
      baseUrl: 'http://localhost:3000',
      getAccessToken: () => 'jwt-token-123',
      fetchImpl: mockFetch as typeof fetch,
    });

    const complaints = await client.listComplaints({
      search: 'CL-2026',
      status: 'Reported',
      sortBy: 'slaDueAt',
      sortOrder: 'asc',
    });
    expect(complaints.items).toEqual([]);

    const notifications = await client.listNotifications({ unreadOnly: true });
    expect(notifications.unreadCount).toBe(0);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});
