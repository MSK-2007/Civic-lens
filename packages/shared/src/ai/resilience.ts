import {
  aiClassificationOutputSchema,
  aiPriorityOutputSchema,
  VERIFIED_EMBEDDING_DIMENSIONS,
  type AIClassificationOutput,
  type AIPriorityOutput,
} from './types.js';

export type AIErrorCode =
  | 'AI_NOT_CONFIGURED'
  | 'AI_SERVER_ONLY'
  | 'AI_TIMEOUT'
  | 'AI_RATE_LIMITED'
  | 'AI_INVALID_INPUT'
  | 'AI_INVALID_RESPONSE'
  | 'AI_PROVIDER_ERROR';

export class AIError extends Error {
  public readonly code: AIErrorCode;
  public readonly retryable: boolean;

  constructor(code: AIErrorCode, message: string, retryable = false) {
    super(message);
    this.name = 'AIError';
    this.code = code;
    this.retryable = retryable;
  }
}

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  timeoutMs: number;
}

export const DEFAULT_AI_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 3,
  baseDelayMs: 250,
  maxDelayMs: 2000,
  timeoutMs: 12000,
};

/**
 * Bounded retry budget for post-response Next.js after() enrichment (~8.2s worst-case)
 * so parallel embedding + classification fit within standard serverless execution limits.
 */
export const BACKGROUND_AI_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 2,
  baseDelayMs: 200,
  maxDelayMs: 500,
  timeoutMs: 4000,
};

export function assertAIServerContext(): void {
  if (typeof window !== 'undefined') {
    throw new AIError(
      'AI_SERVER_ONLY',
      'AI providers must only be invoked in server-side runtimes.',
      false,
    );
  }
}

export async function executeWithTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await Promise.race([
      operation(controller.signal),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener(
          'abort',
          () => {
            reject(
              new AIError('AI_TIMEOUT', `AI operation exceeded timeout of ${timeoutMs}ms.`, true),
            );
          },
          { once: true },
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function executeWithRetry<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  policy: Partial<RetryPolicy> = {},
): Promise<T> {
  const resolved: RetryPolicy = {
    maxAttempts: Math.min(
      Math.max(policy.maxAttempts ?? DEFAULT_AI_RETRY_POLICY.maxAttempts, 1),
      3,
    ),
    baseDelayMs: policy.baseDelayMs ?? DEFAULT_AI_RETRY_POLICY.baseDelayMs,
    maxDelayMs: policy.maxDelayMs ?? DEFAULT_AI_RETRY_POLICY.maxDelayMs,
    timeoutMs: policy.timeoutMs ?? DEFAULT_AI_RETRY_POLICY.timeoutMs,
  };

  let lastError: unknown;
  for (let attempt = 1; attempt <= resolved.maxAttempts; attempt++) {
    try {
      return await executeWithTimeout(operation, resolved.timeoutMs);
    } catch (error) {
      lastError = error;
      const isRetryable = error instanceof AIError ? error.retryable : false;
      if (!isRetryable || attempt === resolved.maxAttempts) {
        throw error;
      }
      const delayMs = Math.min(resolved.baseDelayMs * 2 ** (attempt - 1), resolved.maxDelayMs);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new AIError('AI_PROVIDER_ERROR', 'Unknown AI error');
}

export function parseStructuredClassificationOutput(rawPayload: unknown): AIClassificationOutput {
  const parsed = aiClassificationOutputSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new AIError(
      'AI_INVALID_RESPONSE',
      `Structured AI output failed validation: ${parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`,
      false,
    );
  }
  return parsed.data;
}

export function parseStructuredPriorityOutput(rawPayload: unknown): AIPriorityOutput {
  const parsed = aiPriorityOutputSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new AIError(
      'AI_INVALID_RESPONSE',
      `Structured priority output failed validation: ${parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`,
      false,
    );
  }
  return parsed.data;
}

/**
 * L2-normalizes MRL truncated vectors (e.g. gemini-embedding-001 @ 768 dims)
 * so cosine distance (<=>) in pgvector reflects true unit-sphere cosine similarity.
 */
export function l2NormalizeVector(
  vector: readonly number[],
  expectedDims = VERIFIED_EMBEDDING_DIMENSIONS,
): { normalized: number[]; rawNorm: number; unitNorm: number } {
  if (!Array.isArray(vector) || vector.length !== expectedDims) {
    throw new AIError(
      'AI_INVALID_RESPONSE',
      `Expected ${expectedDims}-dimension embedding vector, received ${Array.isArray(vector) ? vector.length : 0}.`,
      false,
    );
  }

  let sumSq = 0;
  for (const val of vector) {
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      throw new AIError(
        'AI_INVALID_RESPONSE',
        'Embedding vector contains non-finite values.',
        false,
      );
    }
    sumSq += val * val;
  }

  const rawNorm = Math.sqrt(sumSq);
  if (rawNorm <= 1e-12) {
    throw new AIError('AI_INVALID_RESPONSE', 'Embedding vector has near-zero magnitude.', false);
  }

  const normalized = vector.map((val) => Number((val / rawNorm).toFixed(8)));
  let unitSumSq = 0;
  for (const val of normalized) {
    unitSumSq += val * val;
  }

  return {
    normalized,
    rawNorm: Number(rawNorm.toFixed(6)),
    unitNorm: Number(Math.sqrt(unitSumSq).toFixed(6)),
  };
}

export function formatPgVectorLiteral(
  vector: readonly number[],
  expectedDims = VERIFIED_EMBEDDING_DIMENSIONS,
): string {
  if (!Array.isArray(vector) || vector.length !== expectedDims) {
    throw new AIError(
      'AI_INVALID_INPUT',
      `Vector literal requires exactly ${expectedDims} finite numbers.`,
      false,
    );
  }
  const safeValues = vector.map((val) => {
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      throw new AIError('AI_INVALID_INPUT', 'Vector contains invalid numeric value.', false);
    }
    return String(val);
  });
  return `[${safeValues.join(',')}]`;
}

export async function computeSha256Hex(text: string): Promise<string> {
  assertAIServerContext();
  const data = new TextEncoder().encode(text);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
