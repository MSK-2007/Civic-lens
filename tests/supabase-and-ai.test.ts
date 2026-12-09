import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrowserSupabaseClient } from '@civiclens/shared/supabase-browser';
import {
  createAdminSupabaseClient,
  createServerSupabaseClient,
} from '@civiclens/shared/supabase-server';
import { createNativeSupabaseClient } from '@civiclens/shared/supabase-native';
import {
  AIError,
  GeminiProviderAdapter,
  executeWithRetry,
  parseStructuredClassificationOutput,
} from '@civiclens/shared/ai';

describe('Supabase Client Initialization & Runtime Guards', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('initializes browser, server, admin, and native Supabase clients with explicit valid config', () => {
    const browserClient = createBrowserSupabaseClient({
      supabaseUrl: 'https://demo-project.supabase.co',
      supabaseAnonKey: 'anon-key-token',
    });
    expect(browserClient).toBeDefined();

    const serverClient = createServerSupabaseClient({
      supabaseUrl: 'https://demo-project.supabase.co',
      supabaseAnonKey: 'anon-key-token',
      cookies: { getAll: () => [] },
    });
    expect(serverClient).toBeDefined();

    const adminClient = createAdminSupabaseClient({
      supabaseUrl: 'https://demo-project.supabase.co',
      serviceRoleKey: 'service-role-token',
    });
    expect(adminClient).toBeDefined();

    const nativeClient = createNativeSupabaseClient({
      supabaseUrl: 'https://demo-project.supabase.co',
      supabaseAnonKey: 'anon-key-token',
      storage: {
        getItem: async () => null,
        setItem: async () => {},
        removeItem: async () => {},
      },
    });
    expect(nativeClient).toBeDefined();
  });

  it('blocks server/admin Supabase clients and AI adapter from running in browser contexts', () => {
    vi.stubGlobal('window', {});

    expect(() =>
      createAdminSupabaseClient({
        supabaseUrl: 'https://demo-project.supabase.co',
        serviceRoleKey: 'service-role-token',
      }),
    ).toThrow(/server-side runtime/i);

    expect(() => new GeminiProviderAdapter({ apiKey: 'test-key' })).toThrow(/server-side/i);
  });
});

describe('AI Architecture Foundation', () => {
  it('never returns fake AI classifications when live inference is disabled or unconfigured', async () => {
    const unconfigured = new GeminiProviderAdapter({});
    expect(unconfigured.isConfigured()).toBe(false);

    const health = await unconfigured.healthCheck();
    expect(health.configured).toBe(false);
    expect(health.liveInferenceEnabled).toBe(false);

    await expect(
      unconfigured.classifyComplaint({
        title: 'Broken streetlight on 4th Avenue',
        description: 'Streetlight pole #18 has been dark for four nights creating safety risk.',
        hasAttachments: false,
      }),
    ).rejects.toMatchObject({ code: 'AI_NOT_CONFIGURED' });

    const configured = new GeminiProviderAdapter({
      apiKey: 'real-looking-dev-key-123',
      transport: {
        async generateJson() {
          throw new AIError('AI_PROVIDER_ERROR', 'Simulated provider error', false);
        },
        async embedText() {
          throw new AIError('AI_PROVIDER_ERROR', 'Simulated embedding transport error', false);
        },
      },
    });
    expect(configured.isConfigured()).toBe(true);
    await expect(
      configured.generateEmbedding({ text: 'Flooded underpass near railway station' }),
    ).rejects.toBeInstanceOf(AIError);
  });

  it('validates structured AI classification payloads and retries retryable failures safely', async () => {
    const valid = parseStructuredClassificationOutput({
      suggestedCategory: 'water_drainage',
      suggestedPriority: 'Critical',
      priorityScore: 92,
      confidence: 0.94,
      rationale: 'Active water main rupture flooding adjacent residential blocks.',
      urgencySignals: ['water main rupture', 'flooding'],
      modelId: 'gemini-2.5-flash',
    });
    expect(valid.suggestedPriority).toBe('Critical');

    expect(() =>
      parseStructuredClassificationOutput({
        suggestedCategory: 'invalid_dept',
        confidence: 1.5,
      }),
    ).toThrow(/AI_INVALID_RESPONSE|Structured AI output failed validation/);

    let attempts = 0;
    const result = await executeWithRetry(
      async () => {
        attempts += 1;
        if (attempts < 2) {
          throw new AIError('AI_TIMEOUT', 'Transient timeout', true);
        }
        return 'ok';
      },
      { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 5, timeoutMs: 200 },
    );
    expect(result).toBe('ok');
    expect(attempts).toBe(2);
  });
});
