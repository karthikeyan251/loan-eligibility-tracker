interface RateLimitEntry {
  timestamps: number[];
  expiresAt: number;
}

const store = new Map<string, RateLimitEntry>();
let nextSweep = 0;
const MAX_TRACKED_KEYS = 50_000;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Sliding-window in-memory rate limiter for auth endpoints.
 * Default: 5 attempts per 15 minutes per key.
 */
export function checkRateLimit(
  key: string,
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000
): RateLimitResult {
  const now = Date.now();
  if (now >= nextSweep) {
    for (const [tracked, entry] of store) if (entry.expiresAt <= now) store.delete(tracked);
    nextSweep = now + 60_000;
  }
  if (!store.has(key) && store.size >= MAX_TRACKED_KEYS) {
    return { allowed: false, remaining: 0, retryAfterSeconds: 60 };
  }
  const windowStart = now - windowMs;
  const entry = store.get(key) ?? { timestamps: [], expiresAt: 0 };
  const recent = entry.timestamps.filter((ts) => ts > windowStart);

  if (recent.length >= maxAttempts) {
    const oldest = recent[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    store.set(key, { timestamps: recent, expiresAt: recent[recent.length - 1] + windowMs });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  recent.push(now);
  store.set(key, { timestamps: recent, expiresAt: recent[recent.length - 1] + windowMs });
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - recent.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimit(key: string): void {
  store.delete(key);
}

