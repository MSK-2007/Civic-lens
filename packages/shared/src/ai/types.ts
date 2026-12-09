import { z } from 'zod';
import { departmentCategorySchema, complaintPrioritySchema } from '@civiclens/validation';
import type { AiConfidenceLabel, Department } from '@civiclens/types';

export const confidenceScoreSchema = z.number().min(0).max(1);
export type ConfidenceScore = number;

export const AI_CONFIDENCE_CONTRACT_NOTE =
  'Model self-assessment for triage assistance only; not a calibrated statistical probability. Human review is required.';

export const VERIFIED_EMBEDDING_MODEL_DEFAULT = 'gemini-embedding-001';
export const VERIFIED_EMBEDDING_DIMENSIONS = 768;
export const VERIFIED_EMBEDDING_VERSION = 'v1-768-mrl-l2';
export const RETIRED_EMBEDDING_MODELS = ['text-embedding-004'] as const;

export const aiClassificationInputSchema = z.object({
  complaintId: z.string().uuid().optional(),
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().min(15).max(4000),
  ward: z.string().trim().max(100).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  hasAttachments: z.boolean().default(false),
  departments: z
    .array(
      z.object({
        id: z.string().uuid(),
        category: departmentCategorySchema,
        code: z.string().trim().min(1),
        name: z.string().trim().min(1),
        description: z.string().optional().default(''),
        isActive: z.boolean().optional().default(true),
      }),
    )
    .optional(),
});

export type AIClassificationInput = z.infer<typeof aiClassificationInputSchema>;

export const aiClassificationOutputSchema = z.object({
  suggestedCategory: departmentCategorySchema,
  suggestedPriority: complaintPrioritySchema,
  priorityScore: z.number().min(0).max(100),
  confidence: confidenceScoreSchema,
  confidenceLabel: z.enum(['high', 'moderate', 'low']).optional(),
  rationale: z.string().trim().min(10).max(1500),
  keywords: z.array(z.string().trim().min(1).max(60)).max(12).optional().default([]),
  urgencySignals: z.array(z.string().trim().min(1).max(120)).max(10),
  requiresHumanReview: z.boolean().optional().default(true),
  promptInjectionDetected: z.boolean().optional().default(false),
  modelId: z.string().trim().min(1),
});

export type AIClassificationOutput = z.infer<typeof aiClassificationOutputSchema>;

export const aiPriorityInputSchema = z.object({
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().min(15).max(4000),
  departmentName: z.string().trim().min(2).max(160).optional(),
  category: departmentCategorySchema.optional(),
  affectedPeopleEstimate: z.number().int().min(1).max(1000000).nullable().optional(),
  ward: z.string().trim().max(100).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
});

export type AIPriorityInput = z.infer<typeof aiPriorityInputSchema>;

export const aiPriorityOutputSchema = z.object({
  suggestedPriority: complaintPrioritySchema,
  priorityScore: z.number().min(0).max(100),
  confidence: confidenceScoreSchema,
  confidenceLabel: z.enum(['high', 'moderate', 'low']),
  explanation: z.string().trim().min(10).max(1500),
  supportingEvidence: z.array(z.string().trim().min(1).max(200)).max(8),
  requiresHumanReview: z.boolean(),
  promptInjectionDetected: z.boolean().optional().default(false),
  modelId: z.string().trim().min(1),
});

export type AIPriorityOutput = z.infer<typeof aiPriorityOutputSchema>;

export interface EmbeddingInput {
  text: string;
  taskType?: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY' | 'SEMANTIC_SIMILARITY';
}

export interface EmbeddingOutput {
  vector: number[];
  dimensions: number;
  modelId: string;
  embeddingVersion: string;
  normalizedL2Norm: number;
}

export interface AIHealthStatus {
  provider: string;
  configured: boolean;
  liveInferenceEnabled: boolean;
  model: string;
  embeddingModel: string;
  embeddingDimensions: number;
  embeddingCompatible: boolean;
  message: string;
}

export interface AIProvider {
  readonly name: string;
  readonly model: string;
  isConfigured(): boolean;
  healthCheck(): Promise<AIHealthStatus>;
  classifyComplaint(input: AIClassificationInput): Promise<AIClassificationOutput>;
  recommendPriority(input: AIPriorityInput): Promise<AIPriorityOutput>;
}

export interface EmbeddingProvider {
  readonly name: string;
  readonly model: string;
  readonly embeddingModel: string;
  readonly expectedDimensions: number;
  isConfigured(): boolean;
  generateEmbedding(input: EmbeddingInput): Promise<EmbeddingOutput>;
}

export function classifyConfidenceLabel(confidence: number): AiConfidenceLabel {
  if (confidence >= 0.8) return 'high';
  if (confidence >= 0.55) return 'moderate';
  return 'low';
}

export type ActiveDepartmentPromptItem = Pick<
  Department,
  'id' | 'category' | 'code' | 'name' | 'description' | 'isActive'
>;
