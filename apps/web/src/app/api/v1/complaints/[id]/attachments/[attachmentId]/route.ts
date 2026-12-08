import { COMPLAINT_ATTACHMENTS_BUCKET, uuidSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import { createAdminSupabaseClient } from '@civiclens/shared/supabase-server';
import {
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withRouteApiHandler,
} from '@/lib/api-handler';
import { requireAuthorizedComplaintRow, translateDatabaseError } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const DELETE = withRouteApiHandler(async ({ request, params, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:read_own');

  const complaintId = uuidSchema.parse(params.id);
  const attachmentId = uuidSchema.parse(params.attachmentId);

  const complaint = await requireAuthorizedComplaintRow({ supabase, authContext, complaintId });

  const { data: attachment, error: findErr } = await supabase
    .from('complaint_attachments')
    .select('id, uploaded_by, storage_path')
    .eq('id', attachmentId)
    .eq('complaint_id', complaint.id)
    .maybeSingle();

  if (findErr) {
    throw translateDatabaseError(findErr.message, 'Unable to look up attachment.');
  }
  if (!attachment) {
    throw new AppApiError('NOT_FOUND', 'Attachment not found.');
  }

  const canDelete =
    authContext.role === 'administrator' ||
    (complaint.status === 'Reported' && attachment.uploaded_by === authContext.userId);

  if (!canDelete) {
    throw new AppApiError(
      'FORBIDDEN',
      'Only administrators or the uploader (while status is Reported) may delete an attachment.',
    );
  }

  const { error: deleteErr } = await supabase
    .from('complaint_attachments')
    .delete()
    .eq('id', attachment.id)
    .eq('complaint_id', complaint.id);

  if (deleteErr) {
    throw translateDatabaseError(deleteErr.message, 'Failed to delete attachment metadata.');
  }

  const admin = createAdminSupabaseClient();
  await admin.storage.from(COMPLAINT_ATTACHMENTS_BUCKET).remove([attachment.storage_path]);

  logApiEvent('info', 'complaint.attachment_deleted', {
    requestId,
    complaintId: complaint.id,
    attachmentId: attachment.id,
  });

  return {
    data: { deleted: true },
  };
});
