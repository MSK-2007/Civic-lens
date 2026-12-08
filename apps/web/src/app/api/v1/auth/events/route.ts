import { z } from 'zod';
import { AppApiError } from '@civiclens/shared';
import {
  recordUserSecurityEvent,
  requireAuthenticatedUser,
  withApiHandler,
} from '@/lib/api-handler';

export const dynamic = 'force-dynamic';

const securityEventInputSchema = z
  .object({
    eventType: z.enum([
      'auth.login',
      'auth.oauth_login',
      'auth.logout',
      'auth.password_reset',
      'auth.session_restored',
    ]),
    provider: z.string().trim().max(40).optional(),
  })
  .strict();

export const POST = withApiHandler(async ({ request }) => {
  const { user } = await requireAuthenticatedUser(request);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    throw new AppApiError('BAD_REQUEST', 'Request body must be valid JSON.');
  }

  const parsed = securityEventInputSchema.parse(rawBody);

  await recordUserSecurityEvent({
    userId: user.id,
    eventType: parsed.eventType,
    provider: parsed.provider ?? null,
  });

  return { data: { recorded: true } };
});
