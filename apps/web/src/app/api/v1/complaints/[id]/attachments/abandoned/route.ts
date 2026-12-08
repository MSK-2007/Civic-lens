import {
  abandonedAttachmentCleanupSchema,
  COMPLAINT_ATTACHMENTS_BUCKET,
  uuidSchema,
} from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import { createAdminSupabaseClient } from '@civiclens/shared/supabase-server';
import {
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withRouteApiHandler,
} from '@/lib/api-handler';
import { parseJsonRequestBody, requireAuthorizedComplaintRow } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withRouteApiHandler(async ({ request, params, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:read_own');

  const complaintId = uuidSchema.parse(params.id);
  const rawBody = await parseJsonRequestBody(request);
  const parsed = abandonedAttachmentCleanupSchema.parse(rawBody);

  const complaint = await requireAuthorizedComplaintRow({ supabase, authContext, complaintId });
  const requiredPrefix = `${complaint.department_id}/${complaint.id}/`;
  const relativeName = parsed.storagePath.slice(requiredPrefix.length);

  if (
    !parsed.storagePath.startsWith(requiredPrefix) ||
    !relativeName ||
    relativeName.includes('/') ||
    relativeName.includes('\\') ||
    relativeName.includes('..')
  ) {
    throw new AppApiError(
      'FORBIDDEN',
      'Storage path does not match the required <department_id>/<complaint_id>/<filename> structure.',
    );
  }

  // Never delete a committed attachment via abandoned upload cleanup
  const admin = createAdminSupabaseClient();
  const { data: committed } = await admin
    .from('complaint_attachments')
    .select('id')
    .eq('storage_bucket', COMPLAINT_ATTACHMENTS_BUCKET)
    .eq('storage_path', parsed.storagePath)
    .maybeSingle();

  if (committed) {
    throw new AppApiError(
      'CONFLICT',
      'Attachment has already been finalized and must be removed via the attachment DELETE endpoint.',
    );
  }

  await admin.storage.from(COMPLAINT_ATTACHMENTS_BUCKET).remove([parsed.storagePath]);

  logApiEvent('info', 'complaint.abandoned_upload_cleaned', {
    requestId,
    complaintId: complaint.id,
  });

  return { data: { cleaned: true } };
});
