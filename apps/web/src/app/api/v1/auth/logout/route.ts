import {
  createRequestSupabaseClient,
  recordUserSecurityEvent,
  withApiHandler,
} from '@/lib/api-handler';

export const dynamic = 'force-dynamic';

export const POST = withApiHandler(async () => {
  const supabase = await createRequestSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    await recordUserSecurityEvent({
      userId: user.id,
      eventType: 'auth.logout',
      provider: 'session',
    });
  }

  await supabase.auth.signOut();
  return { data: { signedOut: true } };
});
