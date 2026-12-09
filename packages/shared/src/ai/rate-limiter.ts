import { AIError } from './resilience.js';

interface BucketEntry {
  timestamps: number[];
}

const RATE_LIMIT_BUCKETS = new Map<string, BucketEntry>();
const MAX_BUCKETS = 2000;

export interface RateLimitPolicy {
  key: string;
  maxRequests: number;
  windowMs: number;
  nowMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Server-side sliding-window rate limiter preventing unbounded AI calls per authenticated actor.
 */
export function checkAiRateLimit(policy: RateLimitPolicy): RateLimitResult {
  const now = policy.nowMs ?? Date.now();
  const cutoff = now - policy.windowMs;

  if (RATE_LIMIT_BUCKETS.size > MAX_BUCKETS) {
    for (const [k, entry] of RATE_LIMIT_BUCKETS.entries()) {
      const fresh = entry.timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        RATE_LIMIT_BUCKETS.delete(k);
      } else {
        entry.timestamps = fresh;
      }
    }
  }

  const existing = RATE_LIMIT_BUCKETS.get(policy.key);
  const recent = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

  if (recent.length >= policy.maxRequests) {
    const oldestInWindow = recent[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestInWindow + policy.windowMs - now) / 1000),
    );
    RATE_LIMIT_BUCKETS.set(policy.key, { timestamps: recent });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  recent.push(now);
  RATE_LIMIT_BUCKETS.set(policy.key, { timestamps: recent });
  return {
    allowed: true,
    remaining: Math.max(0, policy.maxRequests - recent.length),
    retryAfterSeconds: 0,
  };
}

export function assertAiRateLimit(policy: RateLimitPolicy): void {
  const res = checkAiRateLimit(policy);
  if (!res.allowed) {
    throw new AIError(
      'AI_RATE_LIMITED',
      `AI rate limit exceeded. Try again in ${res.retryAfterSeconds}s.`,
      true,
    );
  }
}

export function clearAiRateLimitBuckets(): void {
  RATE_LIMIT_BUCKETS.clear();
}
