import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { COMPLAINT_PRIORITIES, DEPARTMENT_CATEGORIES } from '@civiclens/types';
import {
  aiClassificationInputSchema,
  aiPriorityInputSchema,
  classifyConfidenceLabel,
  RETIRED_EMBEDDING_MODELS,
  VERIFIED_EMBEDDING_DIMENSIONS,
  VERIFIED_EMBEDDING_MODEL_DEFAULT,
  VERIFIED_EMBEDDING_VERSION,
  type ActiveDepartmentPromptItem,
  type AIClassificationInput,
  type AIClassificationOutput,
  type AIHealthStatus,
  type AIPriorityInput,
  type AIPriorityOutput,
  type AIProvider,
  type EmbeddingInput,
  type EmbeddingOutput,
  type EmbeddingProvider,
} from './types.js';
import {
  buildClassificationPrompt,
  buildPriorityPrompt,
  CLASSIFICATION_SYSTEM_INSTRUCTION,
  PRIORITY_SYSTEM_INSTRUCTION,
} from './prompts.js';
import {
  AIError,
  assertAIServerContext,
  executeWithRetry,
  l2NormalizeVector,
  parseStructuredClassificationOutput,
  parseStructuredPriorityOutput,
  type RetryPolicy,
} from './resilience.js';

export interface GeminiSdkTransport {
  generateJson(params: {
    model: string;
    systemInstruction: string;
    prompt: string;
    responseSchema: Schema;
    signal: AbortSignal;
  }): Promise<unknown>;
  embedText(params: {
    model: string;
    text: string;
    taskType: string;
    outputDimensionality: number;
    signal: AbortSignal;
  }): Promise<number[]>;
}

export interface GeminiProviderConfig {
  apiKey?: string;
  model?: string;
  embeddingModel?: string;
  expectedEmbeddingDimensions?: number;
  retryPolicy?: Partial<RetryPolicy>;
  transport?: GeminiSdkTransport;
}

const PLACEHOLDER_KEY_PATTERN = /^(your-|replace-|changeme|example|placeholder)/i;

const CLASSIFICATION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    suggestedCategory: {
      type: Type.STRING,
      enum: [...DEPARTMENT_CATEGORIES],
    },
    suggestedPriority: {
      type: Type.STRING,
      enum: [...COMPLAINT_PRIORITIES],
    },
    priorityScore: { type: Type.NUMBER },
    confidence: { type: Type.NUMBER },
    confidenceLabel: { type: Type.STRING, enum: ['high', 'moderate', 'low'] },
    rationale: { type: Type.STRING },
    keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
    urgencySignals: { type: Type.ARRAY, items: { type: Type.STRING } },
    requiresHumanReview: { type: Type.BOOLEAN },
  },
  required: [
    'suggestedCategory',
    'suggestedPriority',
    'priorityScore',
    'confidence',
    'rationale',
    'urgencySignals',
    'requiresHumanReview',
  ],
};

const PRIORITY_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    suggestedPriority: {
      type: Type.STRING,
      enum: [...COMPLAINT_PRIORITIES],
    },
    priorityScore: { type: Type.NUMBER },
    confidence: { type: Type.NUMBER },
    confidenceLabel: { type: Type.STRING, enum: ['high', 'moderate', 'low'] },
    explanation: { type: Type.STRING },
    supportingEvidence: { type: Type.ARRAY, items: { type: Type.STRING } },
    requiresHumanReview: { type: Type.BOOLEAN },
  },
  required: [
    'suggestedPriority',
    'priorityScore',
    'confidence',
    'confidenceLabel',
    'explanation',
    'supportingEvidence',
    'requiresHumanReview',
  ],
};

function mapProviderSdkError(
  error: unknown,
  operation: 'classification' | 'priority' | 'embedding',
  model: string,
): AIError {
  if (error instanceof AIError) {
    return error;
  }

  const status =
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    typeof (error as { status: unknown }).status === 'number'
      ? (error as { status: number }).status
      : undefined;
  const rawMsg = error instanceof Error ? error.message : String(error ?? '');

  if (status === 429 || /\b429\b|RESOURCE_EXHAUSTED|rate limit/i.test(rawMsg)) {
    return new AIError('AI_RATE_LIMITED', 'Gemini provider rate limit reached.', true);
  }
  if (status === 404 || /\b404\b|NOT_FOUND|is not found for API version/i.test(rawMsg)) {
    const isRetiredEmbedding = (RETIRED_EMBEDDING_MODELS as readonly string[]).includes(model);
    return new AIError(
      'AI_PROVIDER_ERROR',
      isRetiredEmbedding
        ? `Configured embedding model "${model}" was retired on Gemini API v1beta (404). Update GEMINI_EMBEDDING_MODEL=${VERIFIED_EMBEDDING_MODEL_DEFAULT}.`
        : `Configured Gemini model "${model}" was not found for ${operation}.`,
      false,
    );
  }
  if (
    status === 401 ||
    status === 403 ||
    /\b401\b|\b403\b|API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)
  ) {
    return new AIError(
      'AI_PROVIDER_ERROR',
      'Gemini server credentials were rejected by the AI provider.',
      false,
    );
  }
  if (
    (status !== undefined && status >= 500) ||
    /timeout|aborted|ECONNRESET|ETIMEDOUT|503|502|504/i.test(rawMsg)
  ) {
    return new AIError(
      'AI_PROVIDER_ERROR',
      `Temporary Gemini ${operation} service interruption.`,
      true,
    );
  }

  return new AIError(
    'AI_PROVIDER_ERROR',
    `Gemini ${operation} request failed safely without exposing provider internals.`,
    false,
  );
}

function createGoogleGenAiTransport(apiKey: string): GeminiSdkTransport {
  const ai = new GoogleGenAI({ apiKey });

  return {
    async generateJson({ model, systemInstruction, prompt, responseSchema, signal }) {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          temperature: 0.15,
          maxOutputTokens: 900,
          responseMimeType: 'application/json',
          responseSchema,
          abortSignal: signal,
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        throw new AIError(
          'AI_INVALID_RESPONSE',
          'Gemini returned an empty response payload.',
          false,
        );
      }
      try {
        return JSON.parse(rawText) as unknown;
      } catch {
        throw new AIError('AI_INVALID_RESPONSE', 'Gemini returned invalid JSON.', false);
      }
    },

    async embedText({ model, text, taskType, outputDimensionality, signal }) {
      const response = await ai.models.embedContent({
        model,
        contents: text,
        config: {
          taskType,
          outputDimensionality,
          abortSignal: signal,
        },
      });

      const values = response.embeddings?.[0]?.values;
      if (!Array.isArray(values) || values.length === 0) {
        throw new AIError(
          'AI_INVALID_RESPONSE',
          'Gemini embedding response omitted vector values.',
          false,
        );
      }
      return values;
    },
  };
}

/**
 * Production Gemini provider adapter using @google/genai strictly server-side.
 * Enforces structured JSON validation, active department verification, MRL 768-dim
 * L2 normalization, bounded timeouts/retries, and explicit error reporting.
 */
export class GeminiProviderAdapter implements AIProvider, EmbeddingProvider {
  public readonly name = 'gemini';
  public readonly model: string;
  public readonly embeddingModel: string;
  public readonly expectedDimensions: number;
  public readonly retryPolicy: Partial<RetryPolicy>;
  private readonly apiKey: string | undefined;
  private readonly customTransport?: GeminiSdkTransport;
  private cachedTransport?: GeminiSdkTransport;

  constructor(config: GeminiProviderConfig = {}) {
    assertAIServerContext();
    this.apiKey = config.apiKey?.trim() || undefined;
    this.model = config.model?.trim() || 'gemini-2.5-flash';
    this.embeddingModel = config.embeddingModel?.trim() || VERIFIED_EMBEDDING_MODEL_DEFAULT;
    this.expectedDimensions = config.expectedEmbeddingDimensions ?? VERIFIED_EMBEDDING_DIMENSIONS;
    this.retryPolicy = config.retryPolicy ?? {};
    this.customTransport = config.transport;
  }

  public isConfigured(): boolean {
    if (this.customTransport) {
      return Boolean(this.apiKey && !PLACEHOLDER_KEY_PATTERN.test(this.apiKey)) || true;
    }
    return Boolean(this.apiKey && !PLACEHOLDER_KEY_PATTERN.test(this.apiKey));
  }

  public isEmbeddingModelCompatible(): boolean {
    const isRetired = (RETIRED_EMBEDDING_MODELS as readonly string[]).includes(this.embeddingModel);
    return !isRetired && this.expectedDimensions === VERIFIED_EMBEDDING_DIMENSIONS;
  }

  private getTransport(): GeminiSdkTransport {
    if (this.customTransport) {
      return this.customTransport;
    }
    if (!this.apiKey || PLACEHOLDER_KEY_PATTERN.test(this.apiKey)) {
      throw new AIError(
        'AI_NOT_CONFIGURED',
        'GEMINI_API_KEY is not configured. AI features remain explicitly unavailable.',
        false,
      );
    }
    if (!this.cachedTransport) {
      this.cachedTransport = createGoogleGenAiTransport(this.apiKey);
    }
    return this.cachedTransport;
  }

  public async healthCheck(): Promise<AIHealthStatus> {
    assertAIServerContext();
    const configured = Boolean(this.apiKey && !PLACEHOLDER_KEY_PATTERN.test(this.apiKey));
    const embeddingCompatible = this.isEmbeddingModelCompatible();

    return {
      provider: this.name,
      configured,
      liveInferenceEnabled: configured,
      model: this.model,
      embeddingModel: this.embeddingModel,
      embeddingDimensions: this.expectedDimensions,
      embeddingCompatible,
      message: !configured
        ? 'GEMINI_API_KEY is not configured. Live AI inference returns AI_NOT_CONFIGURED.'
        : !embeddingCompatible
          ? `GEMINI_API_KEY is configured (${this.model}), but GEMINI_EMBEDDING_MODEL="${this.embeddingModel}" is incompatible/retired. Update to ${VERIFIED_EMBEDDING_MODEL_DEFAULT}.`
          : `Gemini live inference ready (${this.model} / ${this.embeddingModel} @ ${this.expectedDimensions}d).`,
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

    if (!this.customTransport && (!this.apiKey || PLACEHOLDER_KEY_PATTERN.test(this.apiKey))) {
      throw new AIError(
        'AI_NOT_CONFIGURED',
        'GEMINI_API_KEY is not configured. Cannot perform complaint classification.',
        false,
      );
    }

    const activeDepartments: ActiveDepartmentPromptItem[] =
      parsedInput.data.departments && parsedInput.data.departments.length > 0
        ? parsedInput.data.departments.filter((d) => d.isActive !== false)
        : DEPARTMENT_CATEGORIES.map((category, idx) => ({
            id: `00000000-0000-4000-8000-00000000000${idx + 1}`,
            category,
            code: category.toUpperCase().slice(0, 6),
            name: category,
            description: category,
            isActive: true,
          }));

    if (activeDepartments.length === 0) {
      throw new AIError(
        'AI_INVALID_INPUT',
        'No active departments available for complaint classification.',
        false,
      );
    }

    const { prompt, injectionDetected } = buildClassificationPrompt({
      title: parsedInput.data.title,
      description: parsedInput.data.description,
      ward: parsedInput.data.ward,
      address: parsedInput.data.address,
      hasAttachments: parsedInput.data.hasAttachments,
      departments: activeDepartments,
    });

    const transport = this.getTransport();
    const rawPayload = await executeWithRetry(async (signal) => {
      try {
        return await transport.generateJson({
          model: this.model,
          systemInstruction: CLASSIFICATION_SYSTEM_INSTRUCTION,
          prompt,
          responseSchema: CLASSIFICATION_RESPONSE_SCHEMA,
          signal,
        });
      } catch (err) {
        throw mapProviderSdkError(err, 'classification', this.model);
      }
    }, this.retryPolicy);

    const record =
      rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)
        ? (rawPayload as Record<string, unknown>)
        : {};

    const normalized = parseStructuredClassificationOutput({
      ...record,
      modelId: this.model,
      confidenceLabel:
        typeof record.confidence === 'number'
          ? classifyConfidenceLabel(record.confidence)
          : undefined,
      promptInjectionDetected: injectionDetected,
      requiresHumanReview:
        injectionDetected ||
        record.suggestedPriority === 'Critical' ||
        record.suggestedPriority === 'High' ||
        Boolean(record.requiresHumanReview ?? true),
    });

    const allowedCategories = new Set(activeDepartments.map((d) => d.category));
    if (!allowedCategories.has(normalized.suggestedCategory)) {
      throw new AIError(
        'AI_INVALID_RESPONSE',
        `Model returned inactive or unknown category "${normalized.suggestedCategory}".`,
        false,
      );
    }

    return normalized;
  }

  public async recommendPriority(input: AIPriorityInput): Promise<AIPriorityOutput> {
    assertAIServerContext();

    const parsedInput = aiPriorityInputSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new AIError(
        'AI_INVALID_INPUT',
        `Invalid priority analysis input: ${parsedInput.error.issues.map((i) => i.message).join('; ')}`,
        false,
      );
    }

    if (!this.customTransport && (!this.apiKey || PLACEHOLDER_KEY_PATTERN.test(this.apiKey))) {
      throw new AIError(
        'AI_NOT_CONFIGURED',
        'GEMINI_API_KEY is not configured. Cannot generate priority recommendation.',
        false,
      );
    }

    const { prompt, injectionDetected } = buildPriorityPrompt(parsedInput.data);
    const transport = this.getTransport();

    const rawPayload = await executeWithRetry(async (signal) => {
      try {
        return await transport.generateJson({
          model: this.model,
          systemInstruction: PRIORITY_SYSTEM_INSTRUCTION,
          prompt,
          responseSchema: PRIORITY_RESPONSE_SCHEMA,
          signal,
        });
      } catch (err) {
        throw mapProviderSdkError(err, 'priority', this.model);
      }
    }, this.retryPolicy);

    const record =
      rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)
        ? (rawPayload as Record<string, unknown>)
        : {};

    const confidence = typeof record.confidence === 'number' ? record.confidence : 0.5;
    return parseStructuredPriorityOutput({
      ...record,
      modelId: this.model,
      confidenceLabel: classifyConfidenceLabel(confidence),
      promptInjectionDetected: injectionDetected,
      requiresHumanReview:
        injectionDetected ||
        record.suggestedPriority === 'Critical' ||
        record.suggestedPriority === 'High' ||
        Boolean(record.requiresHumanReview ?? true),
    });
  }

  public async generateEmbedding(input: EmbeddingInput): Promise<EmbeddingOutput> {
    assertAIServerContext();

    const cleanText = input.text?.trim();
    if (!cleanText) {
      throw new AIError('AI_INVALID_INPUT', 'Embedding input text must not be empty.', false);
    }

    if (!this.customTransport && (!this.apiKey || PLACEHOLDER_KEY_PATTERN.test(this.apiKey))) {
      throw new AIError(
        'AI_NOT_CONFIGURED',
        'GEMINI_API_KEY is not configured. Cannot generate embeddings.',
        false,
      );
    }

    if (!this.isEmbeddingModelCompatible()) {
      throw new AIError(
        'AI_PROVIDER_ERROR',
        `Configured embedding model "${this.embeddingModel}" (expected ${this.expectedDimensions}d) is retired or incompatible. Update GEMINI_EMBEDDING_MODEL=${VERIFIED_EMBEDDING_MODEL_DEFAULT}.`,
        false,
      );
    }

    const transport = this.getTransport();
    const rawVector = await executeWithRetry(async (signal) => {
      try {
        return await transport.embedText({
          model: this.embeddingModel,
          text: cleanText,
          taskType: input.taskType ?? 'SEMANTIC_SIMILARITY',
          outputDimensionality: this.expectedDimensions,
          signal,
        });
      } catch (err) {
        throw mapProviderSdkError(err, 'embedding', this.embeddingModel);
      }
    }, this.retryPolicy);

    const { normalized, unitNorm } = l2NormalizeVector(rawVector, this.expectedDimensions);

    return {
      vector: normalized,
      dimensions: this.expectedDimensions,
      modelId: this.embeddingModel,
      embeddingVersion: VERIFIED_EMBEDDING_VERSION,
      normalizedL2Norm: unitNorm,
    };
  }
}

export function createGeminiProviderFromEnv(
  env: Record<string, string | undefined> = process.env,
): GeminiProviderAdapter {
  return new GeminiProviderAdapter({
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_MODEL || 'gemini-2.5-flash',
    embeddingModel: env.GEMINI_EMBEDDING_MODEL || VERIFIED_EMBEDDING_MODEL_DEFAULT,
    expectedEmbeddingDimensions: VERIFIED_EMBEDDING_DIMENSIONS,
  });
}
