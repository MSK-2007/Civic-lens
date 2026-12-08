import { aiClassificationOutputSchema, type AIClassificationOutput } from './types.js';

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
