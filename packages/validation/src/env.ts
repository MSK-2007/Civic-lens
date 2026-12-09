import { z } from 'zod';

const placeholderPattern = /^(your-|replace-|changeme|example|placeholder)/i;
const placeholderUrlPattern = /your-project-ref|example\.supabase\.co/i;

const nonPlaceholderString = (name: string) =>
  z
    .string({ required_error: `${name} is required` })
    .trim()
    .min(1, `${name} must not be empty`)
    .refine((val) => !placeholderPattern.test(val), {
      message: `${name} still contains a placeholder value`,
    });

const supabaseUrlSchema = (name: string) =>
  nonPlaceholderString(name).pipe(
    z
      .string()
      .url(`${name} must be a valid URL`)
      .refine((val) => !placeholderUrlPattern.test(val), {
        message: `${name} still contains a placeholder project URL`,
      })
      .refine(
        (val) =>
          val.startsWith('https://') ||
          val.startsWith('http://localhost') ||
          val.startsWith('http://127.0.0.1'),
        {
          message: `${name} must use https:// (or localhost for local development)`,
        },
      ),
  );

export const publicWebEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: supabaseUrlSchema('NEXT_PUBLIC_SUPABASE_URL'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: nonPlaceholderString('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
  NEXT_PUBLIC_APP_URL: z
    .string()
    .trim()
    .url('NEXT_PUBLIC_APP_URL must be a valid URL')
    .default('http://localhost:3000'),
});

export const serverEnvSchema = publicWebEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: nonPlaceholderString('SUPABASE_SERVICE_ROLE_KEY').refine(
    (val) => !val.startsWith('sb_publishable_'),
    {
      message:
        'SUPABASE_SERVICE_ROLE_KEY must be a Supabase secret/service_role key, not a sb_publishable_ key',
    },
  ),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-2.5-flash'),
  GEMINI_EMBEDDING_MODEL: z.string().trim().min(1).default('gemini-embedding-001'),
});

export const expoEnvSchema = z.object({
  EXPO_PUBLIC_SUPABASE_URL: supabaseUrlSchema('EXPO_PUBLIC_SUPABASE_URL'),
  EXPO_PUBLIC_SUPABASE_ANON_KEY: nonPlaceholderString('EXPO_PUBLIC_SUPABASE_ANON_KEY'),
  EXPO_PUBLIC_API_URL: z
    .string()
    .trim()
    .url('EXPO_PUBLIC_API_URL must be a valid URL')
    .default('http://localhost:3000'),
});

export type PublicWebEnv = z.infer<typeof publicWebEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type ExpoEnv = z.infer<typeof expoEnvSchema>;

export interface EnvValidationIssue {
  key: string;
  message: string;
}

export class EnvValidationError extends Error {
  public readonly issues: EnvValidationIssue[];

  constructor(scope: string, issues: EnvValidationIssue[]) {
    const summary = issues.map((issue) => `${issue.key}: ${issue.message}`).join('; ');
    super(`Environment validation failed for ${scope}: ${summary}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

function formatZodIssues(error: z.ZodError): EnvValidationIssue[] {
  return error.issues.map((issue) => ({
    key: issue.path.join('.') || 'ENV',
    message: issue.message,
  }));
}

export function validatePublicWebEnv(
  env: Record<string, string | undefined>,
): { success: true; data: PublicWebEnv } | { success: false; issues: EnvValidationIssue[] } {
  const result = publicWebEnvSchema.safeParse(env);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, issues: formatZodIssues(result.error) };
}

export function validateServerEnv(
  env: Record<string, string | undefined>,
): { success: true; data: ServerEnv } | { success: false; issues: EnvValidationIssue[] } {
  const result = serverEnvSchema.safeParse(env);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, issues: formatZodIssues(result.error) };
}

export function validateExpoEnv(
  env: Record<string, string | undefined>,
): { success: true; data: ExpoEnv } | { success: false; issues: EnvValidationIssue[] } {
  const result = expoEnvSchema.safeParse(env);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, issues: formatZodIssues(result.error) };
}

export function requirePublicWebEnv(env: Record<string, string | undefined>): PublicWebEnv {
  const result = validatePublicWebEnv(env);
  if (!result.success) {
    throw new EnvValidationError('public-web', result.issues);
  }
  return result.data;
}

export function requireServerEnv(env: Record<string, string | undefined>): ServerEnv {
  const result = validateServerEnv(env);
  if (!result.success) {
    throw new EnvValidationError('server', result.issues);
  }
  return result.data;
}

export function requireExpoEnv(env: Record<string, string | undefined>): ExpoEnv {
  const result = validateExpoEnv(env);
  if (!result.success) {
    throw new EnvValidationError('expo', result.issues);
  }
  return result.data;
}
