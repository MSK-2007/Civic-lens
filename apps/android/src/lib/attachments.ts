import { ALLOWED_ATTACHMENT_MIME_TYPES, MAX_ATTACHMENT_BYTES } from '@civiclens/validation';
import type { AttachmentWithUrl } from '@civiclens/types';
import { getAndroidApiClient } from './api';

export interface PendingAndroidAttachment {
  uri: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  caption?: string;
}

export function normalizeAttachmentMimeType(rawMime?: string | null, filename?: string): string {
  const lower = (rawMime ?? '').toLowerCase();
  if ((ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(lower)) {
    return lower;
  }
  const ext = (filename ?? '').split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'pdf':
      return 'application/pdf';
    default:
      return lower || 'application/octet-stream';
  }
}

export async function uploadAndroidComplaintAttachment(
  complaintId: string,
  file: PendingAndroidAttachment,
): Promise<AttachmentWithUrl> {
  const mimeType = normalizeAttachmentMimeType(file.mimeType, file.filename);
  if (!(ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(mimeType)) {
    throw new Error(`Unsupported attachment type "${mimeType}". Allowed: JPEG, PNG, WEBP, PDF.`);
  }

  const localRes = await fetch(file.uri);
  const arrayBuffer = await localRes.arrayBuffer();
  const actualSize = file.sizeBytes > 0 ? file.sizeBytes : arrayBuffer.byteLength;

  if (actualSize <= 0 || actualSize > MAX_ATTACHMENT_BYTES) {
    throw new Error('Attachment file size must be between 1 byte and 25 MiB.');
  }

  const apiClient = getAndroidApiClient();
  const intent = await apiClient.createAttachmentUploadUrl(complaintId, {
    filename: file.filename,
    mimeType,
    sizeBytes: actualSize,
    caption: file.caption?.trim() || undefined,
  });

  const putRes = await fetch(intent.signedUploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': mimeType,
    },
    body: arrayBuffer,
  });

  if (!putRes.ok) {
    await apiClient
      .cleanupAbandonedAttachment(complaintId, intent.storagePath)
      .catch(() => undefined);
    throw new Error(`Storage upload failed (HTTP ${putRes.status}).`);
  }

  try {
    const finalized = await apiClient.finalizeAttachment(complaintId, {
      attachmentId: intent.attachmentId,
      storagePath: intent.storagePath,
      originalFilename: file.filename,
      mimeType,
      sizeBytes: actualSize,
      caption: file.caption?.trim() || null,
    });
    return finalized.attachment;
  } catch (err) {
    await apiClient
      .cleanupAbandonedAttachment(complaintId, intent.storagePath)
      .catch(() => undefined);
    throw err;
  }
}
