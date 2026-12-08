import {
  COMPLAINT_ATTACHMENTS_BUCKET,
  finalizeAttachmentInputSchema,
  uuidSchema,
} from '@civiclens/validation';
import { createAdminSupabaseClient } from '@civiclens/shared/supabase-server';
import {
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withRouteApiHandler,
} from '@/lib/api-handler';
import {
  parseJsonRequestBody,
  requireAuthorizedComplaintRow,
  translateDatabaseError,
} from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withRouteApiHandler(async ({ request, params, requestId }) => {
  const { authContext, supabase, user } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:read_own');

  const complaintId = uuidSchema.parse(params.id);
  const rawBody = await parseJsonRequestBody(request);
  const parsed = finalizeAttachmentInputSchema.parse(rawBody);

  await requireAuthorizedComplaintRow({ supabase, authContext, complaintId });

  const { data: row, error: rpcError } = await supabase.rpc('finalize_complaint_attachment', {
    p_attachment_id: parsed.attachmentId,
    p_complaint_id: complaintId,
    p_storage_path: parsed.storagePath,
    p_original_filename: parsed.originalFilename,
    p_mime_type: parsed.mimeType,
    p_size_bytes: parsed.sizeBytes,
    p_caption: parsed.caption ?? null,
  });

  if (rpcError || !row) {
    throw translateDatabaseError(
      rpcError?.message ?? 'Failed to finalize complaint attachment.',
      'Attachment finalization failed.',
    );
  }

  const admin = createAdminSupabaseClient();
  const { data: signed } = await admin.storage
    .from(COMPLAINT_ATTACHMENTS_BUCKET)
    .createSignedUrl(row.storage_path, 900);

  logApiEvent('info', 'complaint.attachment_added', {
    requestId,
    complaintId,
    attachmentId: row.id,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
  });

  return {
    status: 201,
    data: {
      attachment: {
        id: row.id,
        complaintId: row.complaint_id,
        uploadedBy: row.uploaded_by,
        storageBucket: row.storage_bucket,
        storagePath: row.storage_path,
        originalFilename: row.original_filename,
        mimeType: row.mime_type,
        sizeBytes: row.size_bytes,
        caption: row.caption,
        createdAt: row.created_at,
        signedDownloadUrl: signed?.signedUrl ?? null,
        uploadedByName: user.fullName,
      },
    },
  };
});
