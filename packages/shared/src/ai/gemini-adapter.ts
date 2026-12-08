import {
  aiClassificationInputSchema,
  type AIClassificationInput,
  type AIClassificationOutput,
  type AIHealthStatus,
  type AIProvider,
  type EmbeddingInput,
  type EmbeddingOutput,
  type EmbeddingProvider,
} from './types.js';
import { AIError, assertAIServerContext, type RetryPolicy } from './resilience.js';

export interface GeminiProviderConfig {
  apiKey?: string;
  model?: string;
  embeddingModel?: string;
  expectedEmbeddingDimensions?: number;
  retryPolicy?: Partial<RetryPolicy>;
}

const PLACEHOLDER_KEY_PATTERN = /^(your-|replace-|changeme|example|placeholder)/i;

/**
 * Gemini provider adapter foundation for Phase 01.
 *
 * Enforces server-side execution, validates inputs, exposes configurable model selection,
 * and rejects live inference calls cleanly until Phase 05 activates the Gemini SDK transport.
 */
export class GeminiProviderAdapter implements AIProvider, EmbeddingProvider {
  public readonly name = 'gemini';
  public readonly model: string;
  public readonly embeddingModel: string;
  public readonly expectedDimensions: number;
  public readonly retryPolicy: Partial<RetryPolicy>;
  private readonly apiKey: string | undefined;

  constructor(config: GeminiProviderConfig = {}) {
    assertAIServerContext();
    this.apiKey = config.apiKey?.trim() || undefined;
    this.model = config.model?.trim() || 'gemini-2.5-flash';
    this.embeddingModel = config.embeddingModel?.trim() || 'text-embedding-004';
    this.expectedDimensions = config.expectedEmbeddingDimensions ?? 768;
    this.retryPolicy = config.retryPolicy ?? {};
  }

  public isConfigured(): boolean {
    return Boolean(this.apiKey && !PLACEHOLDER_KEY_PATTERN.test(this.apiKey));
  }

  public async healthCheck(): Promise<AIHealthStatus> {
    assertAIServerContext();
    const configured = this.isConfigured();
    return {
      provider: this.name,
      configured,
      liveInferenceEnabled: false,
      model: this.model,
      embeddingModel: this.embeddingModel,
      message: configured
        ? 'Gemini API key is configured; live model inference is scheduled for Phase 05.'
        : 'GEMINI_API_KEY is not configured. AI inference remains disabled.',
    };
  }

  public async classifyComplaint(input: AIClassificationInput): Promise<AIClassificationOutput> {
    assertAIServerContext();

    const parsedInput = aiClassificationInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new AIError(
        'AI_INVALID_INPUT',
        `Invalid classification input: ${parsedInput.error.issues.map((i) => i.message).join('; ')}`,
        false,
      );
    }

    if (!this.isConfigured()) {
      throw new AIError(
        'AI_NOT_CONFIGURED',
        'GEMINI_API_KEY is not configured. Cannot perform complaint classification.',
        false,
      );
    }

    throw new AIError(
      'AI_NOT_CONFIGURED',
      'Gemini live classification transport is scheduled for Phase 05; no mock classification is returned.',
      false,
    );
  }

  public async generateEmbedding(input: EmbeddingInput): Promise<EmbeddingOutput> {
    assertAIServerContext();

    if (!input.text || input.text.trim().length === 0) {
      throw new AIError('AI_INVALID_INPUT', 'Embedding input text must not be empty.', false);
    }

    if (!this.isConfigured()) {
      throw new AIError(
        'AI_NOT_CONFIGURED',
        'GEMINI_API_KEY is not configured. Cannot generate embeddings.',
        false,
      );
    }

    throw new AIError(
      'AI_NOT_CONFIGURED',
      'Gemini live embedding transport is scheduled for Phase 05; no mock embedding is returned.',
      false,
    );
  }
}

export function createGeminiProviderFromEnv(
  env: Record<string, string | undefined> = process.env,
): GeminiProviderAdapter {
  return new GeminiProviderAdapter({
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_MODEL || 'gemini-2.5-flash',
    embeddingModel: env.GEMINI_EMBEDDING_MODEL || 'text-embedding-004',
  });
}
