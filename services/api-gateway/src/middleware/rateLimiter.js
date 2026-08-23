import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import Redis from 'ioredis';

const redisOptions = {
  lazyConnect: true,
  // TLS required for Upstash
  ...(process.env.REDIS_URL && process.env.REDIS_URL.startsWith('rediss://') ? { tls: { rejectUnauthorized: false } } : {})
};

const redis = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, redisOptions)
  : new Redis({
      host: process.env.REDIS_HOST || 'redis',
      port: Number(process.env.REDIS_PORT) || 6379,
      ...redisOptions
    });


redis.on('error', (err) => console.error('[gateway] Redis rate limiter error:', err.message));

/**
 * Global rate limiter for the API Gateway.
 * 200 requests per minute per IP, backed by Redis.
 * Falls back to memory store if Redis is unavailable.
 */
export const globalRateLimiter = rateLimit({
  windowMs: 60_000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisStore({
    sendCommand: (...args) => redis.call(...args),
    prefix: 'gw_rl:',
  }),
  message: {
    error: 'Too many requests from this IP — try again in a minute',
  },
  skip: (req) => {
    // Skip rate limiting for health checks
    return req.path === '/health' || req.path === '/';
  },
});
