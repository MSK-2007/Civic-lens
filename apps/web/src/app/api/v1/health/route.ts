import { NextResponse, type NextRequest } from 'next/server';
import { validateServerEnv } from '@civiclens/validation';
import { createSuccessEnvelope, logApiEvent } from '@civiclens/shared';
import { createAdminSupabaseClient } from '@civiclens/shared/supabase-server';
import { createGeminiProviderFromEnv } from '@civiclens/shared/ai';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const requestId = request.headers.get('x-request-id') || crypto.randomUUID();
  const envCheck = validateServerEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    GEMINI_EMBEDDING_MODEL: process.env.GEMINI_EMBEDDING_MODEL,
  });

  const environmentStatus = envCheck.success
    ? { ok: true, message: 'Required server environment variables are configured.' }
    : {
        ok: false,
        message: `Missing or placeholder environment variables: ${envCheck.issues
          .map((i) => i.key)
          .join(', ')}`,
      };

  let databaseStatus: { ok: boolean; latencyMs: number | null; message: string };
  if (!envCheck.success) {
    databaseStatus = {
      ok: false,
      latencyMs: null,
      message:
        'Database connectivity check skipped because Supabase environment variables are not configured.',
    };
  } else {
    const start = Date.now();
    try {
      const adminClient = createAdminSupabaseClient({
        supabaseUrl: envCheck.data.NEXT_PUBLIC_SUPABASE_URL,
        serviceRoleKey: envCheck.data.SUPABASE_SERVICE_ROLE_KEY,
      });

      const { error } = await adminClient
        .from('departments')
        .select('id', { count: 'exact', head: true });

      const latencyMs = Date.now() - start;
      if (error) {
        databaseStatus = {
          ok: false,
          latencyMs,
          message: `Supabase query failed: ${error.message}`,
        };
      } else {
        databaseStatus = {
          ok: true,
          latencyMs,
          message: 'Supabase PostgreSQL connection verified.',
        };
      }
    } catch (error) {
      databaseStatus = {
        ok: false,
        latencyMs: Date.now() - start,
        message: error instanceof Error ? error.message : 'Database connection failed.',
      };
    }
  }

  const aiProvider = createGeminiProviderFromEnv(process.env);
  const aiHealth = await aiProvider.healthCheck();

  const overallStatus: 'healthy' | 'degraded' | 'unhealthy' =
    environmentStatus.ok && databaseStatus.ok
      ? aiHealth.configured
        ? 'healthy'
        : 'degraded'
      : 'unhealthy';

  const httpStatus = overallStatus === 'unhealthy' ? 503 : 200;

  logApiEvent(overallStatus === 'unhealthy' ? 'warn' : 'info', 'api.health.checked', {
    requestId,
    overallStatus,
    dbOk: databaseStatus.ok,
    envOk: environmentStatus.ok,
  });

  return NextResponse.json(
    createSuccessEnvelope(
      {
        status: overallStatus,
        service: 'civiclens-web-api',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
        checks: {
          environment: environmentStatus,
          database: databaseStatus,
          ai: {
            configured: aiHealth.configured,
            liveInferenceEnabled: aiHealth.liveInferenceEnabled,
            message: aiHealth.message,
          },
        },
      },
      requestId,
    ),
    {
      status: httpStatus,
      headers: { 'X-Request-Id': requestId },
    },
  );
}
