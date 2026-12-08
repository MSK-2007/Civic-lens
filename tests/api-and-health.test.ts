import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  createErrorEnvelope,
  createSuccessEnvelope,
  errorCodeToHttpStatus,
  sanitizeLogMeta,
} from '@civiclens/shared';
import { CivicLensApiClient, CivicLensApiClientError } from '@civiclens/api-client';
import { GET as getHealth } from '@/app/api/v1/health/route';

describe('API Envelope, Logging Redaction & Client', () => {
  it('maps error codes to HTTP status codes and produces consistent envelopes', () => {
    expect(errorCodeToHttpStatus('VALIDATION_ERROR')).toBe(422);
    expect(errorCodeToHttpStatus('UNAUTHORIZED')).toBe(401);
    expect(errorCodeToHttpStatus('FORBIDDEN')).toBe(403);
    expect(errorCodeToHttpStatus('SERVICE_UNAVAILABLE')).toBe(503);

    const ok = createSuccessEnvelope({ status: 'ok' }, 'req-123');
    expect(ok.success).toBe(true);
    expect(ok.meta.version).toBe('v1');
    expect(ok.meta.requestId).toBe('req-123');

    const err = createErrorEnvelope('UNAUTHORIZED', 'Auth required', 'req-456');
    expect(err.success).toBe(false);
    expect(err.error.code).toBe('UNAUTHORIZED');
    expect(err.error.requestId).toBe('req-456');
  });

  it('redacts sensitive credential keys before logging', () => {
    const sanitized = sanitizeLogMeta({
      requestId: 'req-1',
      authorization: 'Bearer secret-jwt',
      nested: {
        SUPABASE_SERVICE_ROLE_KEY: 'super-secret',
        GEMINI_API_KEY: 'gemini-secret',
        safeField: 'visible',
      },
    });

    expect(sanitized.authorization).toBe('[REDACTED]');
    expect((sanitized.nested as Record<string, unknown>).SUPABASE_SERVICE_ROLE_KEY).toBe(
      '[REDACTED]',
    );
    expect((sanitized.nested as Record<string, unknown>).GEMINI_API_KEY).toBe('[REDACTED]');
    expect((sanitized.nested as Record<string, unknown>).safeField).toBe('visible');
  });

  it('parses versioned API envelopes and throws typed errors in CivicLensApiClient', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(createSuccessEnvelope({ departments: [] }, 'req-ok')), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = new CivicLensApiClient({
      baseUrl: 'https://civiclens.local',
      getAccessToken: () => 'access-token-123',
      fetchImpl: fetchMock,
    });

    const data = await client.listDepartments();
    expect(data.departments).toEqual([]);

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify(createErrorEnvelope('UNAUTHORIZED', 'Token expired', 'req-err')),
        {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    await expect(client.getProfile()).rejects.toMatchObject({
      name: 'CivicLensApiClientError',
      code: 'UNAUTHORIZED',
      statusCode: 401,
      requestId: 'req-err',
    });

    expect(CivicLensApiClientError).toBeDefined();
  });

  it('invokes default global fetch with globalThis receiver rather than the client instance', async () => {
    const originalFetch = globalThis.fetch;
    const strictWindowFetch = vi.fn(async function (this: unknown) {
      if (this !== globalThis) {
        throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation");
      }
      return new Response(JSON.stringify(createSuccessEnvelope({ departments: [] }, 'req-bind')), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    globalThis.fetch = strictWindowFetch as unknown as typeof fetch;
    try {
      const client = new CivicLensApiClient({ baseUrl: 'https://civiclens.local' });
      const data = await client.listDepartments();
      expect(data.departments).toEqual([]);
      expect(strictWindowFetch).toHaveBeenCalledTimes(1);

      const explicitSameFetchClient = new CivicLensApiClient({
        baseUrl: 'https://civiclens.local',
        fetchImpl: globalThis.fetch,
      });
      const data2 = await explicitSameFetchClient.listDepartments();
      expect(data2.departments).toEqual([]);
      expect(strictWindowFetch).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('reports unhealthy status truthfully when Supabase env is not configured on /api/v1/health', async () => {
    const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;

    try {
      const request = new NextRequest('http://localhost:3000/api/v1/health');
      const response = await getHealth(request);
      expect(response.status).toBe(503);
      const body = (await response.json()) as {
        success: boolean;
        data: {
          status: string;
          checks: { environment: { ok: boolean }; database: { ok: boolean } };
        };
      };
      expect(body.success).toBe(true);
      expect(body.data.status).toBe('unhealthy');
      expect(body.data.checks.environment.ok).toBe(false);
      expect(body.data.checks.database.ok).toBe(false);
    } finally {
      if (originalUrl !== undefined) {
        process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
      }
    }
  });
});
