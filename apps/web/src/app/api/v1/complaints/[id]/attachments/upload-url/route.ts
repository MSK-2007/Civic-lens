import { randomUUID } from 'node:crypto';
import {
  attachmentUploadIntentSchema,
  COMPLAINT_ATTACHMENTS_BUCKET,
  MAX_ATTACHMENTS_PER_COMPLAINT,
  uuidSchema,
} from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import { assertPermission, requireAuthenticatedUser, withRouteApiHandler } from '@/lib/api-handler';
import {
  parseJsonRequestBody,
  requireAuthorizedComplaintRow,
  sanitizeStorageFilename,
} from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withRouteApiHandler(async ({ request, params }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:read_own');

  const complaintId = uuidSchema.parse(params.id);
  const rawBody = await parseJsonRequestBody(request);
  const parsed = attachmentUploadIntentSchema.parse(rawBody);

  const complaint = await requireAuthorizedComplaintRow({
    supabase,
    authContext,
    complaintId,
  });

  const { count, error: countErr } = await supabase
    .from('complaint_attachments')
    .select('id', { count: 'exact', head: true })
    .eq('complaint_id', complaint.id);

  if (countErr) {
    throw new AppApiError('INTERNAL_ERROR', 'Unable to verify existing attachment count.');
  }
  if ((count ?? 0) >= MAX_ATTACHMENTS_PER_COMPLAINT) {
    throw new AppApiError(
      'VALIDATION_ERROR',
      `Maximum of ${MAX_ATTACHMENTS_PER_COMPLAINT} attachments per complaint reached.`,
    );
  }

  const attachmentId = randomUUID();
  const safeName = sanitizeStorageFilename(parsed.filename);
  const storagePath = `${complaint.department_id}/${complaint.id}/${attachmentId}_${safeName}`;

  const { data: uploadData, error: storageErr } = await supabase.storage
    .from(COMPLAINT_ATTACHMENTS_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (storageErr || !uploadData) {
    throw new AppApiError(
      'INTERNAL_ERROR',
      `Unable to issue signed upload URL: ${storageErr?.message ?? 'Unknown storage error'}`,
    );
  }

  return {
    data: {
      attachmentId,
      storageBucket: COMPLAINT_ATTACHMENTS_BUCKET,
      storagePath,
      signedUploadUrl: uploadData.signedUrl,
      token: uploadData.token,
    },
  };
});
