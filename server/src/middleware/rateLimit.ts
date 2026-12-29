import type { Request, Response, NextFunction } from 'express';
import type { AuthedRequest } from '../types.js';

type Bucket = { count: number; resetAt: number };

/**
 * Lightweight in-memory sliding-window rate limiter per user/IP.
 * Protects expensive endpoints (AI generation, software builder, video creation, billing).
 */
export function createRateLimiter(options: { windowMs: number; max: number; keyPrefix: string }) {
  const buckets = new Map<string, Bucket>();

  // Periodic cleanup to avoid unbounded memory growth.
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets.entries()) {
      if (now >= bucket.resetAt) buckets.delete(key);
    }
  }, Math.max(options.windowMs, 60_000));
  cleanupTimer.unref?.();

  return (req: Request, res: Response, next: NextFunction) => {
    const uid = (req as AuthedRequest).user?.uid;
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${uid || ip}`;
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, options.max - bucket.count);
    res.setHeader('x-ratelimit-limit', String(options.max));
    res.setHeader('x-ratelimit-remaining', String(remaining));

    if (bucket.count > options.max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader('retry-after', String(retryAfter));
      return res.status(429).json({
        error: 'RATE_LIMIT_EXCEEDED',
        message: `Muitas solicitações em pouco tempo. Aguarde ${retryAfter}s e tente novamente.`,
      });
    }

    next();
  };
}
