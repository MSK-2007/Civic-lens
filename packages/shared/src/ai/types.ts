import { z } from 'zod';
import { departmentCategorySchema, complaintPrioritySchema } from '@civiclens/validation';

export const confidenceScoreSchema = z.number().min(0).max(1);
export type ConfidenceScore = number;

export const aiClassificationInputSchema = z.object({
  complaintId: z.string().uuid().optional(),
  title: z.string().trim().min(5).max(160),
  description: z.string().trim().min(15).max(4000),
  ward: z.string().trim().max(100).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  hasAttachments: z.boolean().default(false),
});

export type AIClassificationInput = z.infer<typeof aiClassificationInputSchema>;

export const aiClassificationOutputSchema = z.object({
  suggestedCategory: departmentCategorySchema,
  suggestedPriority: complaintPrioritySchema,
  priorityScore: z.number().min(0).max(100),
  confidence: confidenceScoreSchema,
  rationale: z.string().trim().min(10).max(1500),
  urgencySignals: z.array(z.string().trim().min(1).max(120)).max(10),
  modelId: z.string().trim().min(1),
});

export type AIClassificationOutput = z.infer<typeof aiClassificationOutputSchema>;

export interface EmbeddingInput {
  text: string;
  taskType?: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY' | 'SEMANTIC_SIMILARITY';
}

export interface EmbeddingOutput {
  vector: number[];
  dimensions: number;
  modelId: string;
}

export interface AIHealthStatus {
  provider: string;
  configured: boolean;
  liveInferenceEnabled: boolean;
  model: string;
  embeddingModel: string;
  message: string;
}

export interface AIProvider {
  readonly name: string;
  readonly model: string;
  isConfigured(): boolean;
  healthCheck(): Promise<AIHealthStatus>;
  classifyComplaint(input: AIClassificationInput): Promise<AIClassificationOutput>;
}

export interface EmbeddingProvider {
  readonly name: string;
  readonly model: string;
  readonly expectedDimensions: number;
  isConfigured(): boolean;
  generateEmbedding(input: EmbeddingInput): Promise<EmbeddingOutput>;
}
