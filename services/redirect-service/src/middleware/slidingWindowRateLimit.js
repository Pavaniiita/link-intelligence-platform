/**
 * Sliding Window Rate Limiter using Redis Sorted Sets.
 *
 * Strategy: For each IP, maintain a sorted set of request timestamps (score = ms timestamp).
 * On each request:
 *   1. Remove entries older than the window.
 *   2. Count remaining entries.
 *   3. If count >= limit → reject with 429.
 *   4. Otherwise, add current timestamp and allow.
 *
 * This provides true sliding window behavior (not fixed bucket).
 */

const WINDOW_MS = 60_000; // 1 minute
const MAX_REQUESTS = 100;  // per IP per window
const RATE_PREFIX = 'rl:';

/**
 * Creates a sliding-window rate limiter middleware factory.
 * @param {import('ioredis').Redis} redis
 * @param {{ windowMs?: number, max?: number }} [options]
 * @returns {import('express').RequestHandler}
 */
export function createSlidingWindowLimiter(redis, options = {}) {
  const windowMs = options.windowMs ?? WINDOW_MS;
  const max = options.max ?? MAX_REQUESTS;

  return async function slidingWindowRateLimit(req, res, next) {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const key = `${RATE_PREFIX}${ip}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    try {
      const pipeline = redis.pipeline();
      pipeline.zremrangebyscore(key, '-inf', windowStart);
      pipeline.zcard(key);
      pipeline.zadd(key, now, `${now}-${Math.random()}`);
      pipeline.expire(key, Math.ceil(windowMs / 1000));

      const results = await pipeline.exec();
      const count = results[1][1]; // zcard result (before zadd)

      // Set rate limit headers
      res.setHeader('X-RateLimit-Limit', max);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, max - count - 1));
      res.setHeader('X-RateLimit-Reset', new Date(now + windowMs).toISOString());

      if (count >= max) {
        const retryAfter = Math.ceil(windowMs / 1000);
        res.setHeader('Retry-After', retryAfter);
        return res.status(429).json({
          error: 'Too many requests — rate limit exceeded',
          retryAfter,
        });
      }

      next();
    } catch (err) {
      // On Redis failure, allow through (fail open) to avoid blocking legitimate traffic
      console.error('[rate-limiter] Redis error, failing open:', err.message);
      next();
    }
  };
}
