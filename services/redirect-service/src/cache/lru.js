import Redis from 'ioredis';

const CACHE_PREFIX = 'link:';
const DEFAULT_TTL = 3600; // 1 hour in seconds

/**
 * Creates and returns a configured Redis client.
 * @returns {Redis}
 */
export function createRedisClient() {
  const redisOptions = {
    lazyConnect: true,
    retryStrategy: (times) => Math.min(times * 100, 3000),
    ...(process.env.REDIS_URL && process.env.REDIS_URL.startsWith('rediss://') ? { tls: { rejectUnauthorized: false } } : {})
  };

  const client = process.env.REDIS_URL
    ? new Redis(process.env.REDIS_URL, redisOptions)
    : new Redis({
        host: process.env.REDIS_HOST || 'redis',
        port: Number(process.env.REDIS_PORT) || 6379,
        ...redisOptions
      });

  client.on('connect', () => console.log('[redirect-service] Redis connected'));
  client.on('error', (err) => console.error('[redirect-service] Redis error:', err.message));

  return client;
}

/**
 * Retrieve a cached link by short code.
 * @param {Redis} redis
 * @param {string} shortCode
 * @returns {Promise<object|null>}
 */
export async function cacheGet(redis, shortCode) {
  try {
    const raw = await redis.get(`${CACHE_PREFIX}${shortCode}`);
    if (!raw) return null;
    // Extend TTL on access (sliding window behavior)
    await redis.expire(`${CACHE_PREFIX}${shortCode}`, DEFAULT_TTL);
    return JSON.parse(raw);
  } catch (err) {
    console.error('[LRU cache] GET error:', err.message);
    return null; // Cache miss — fall through to DB
  }
}

/**
 * Store a link in the cache.
 * @param {Redis} redis
 * @param {string} shortCode
 * @param {object} linkData
 * @param {number} [ttl=DEFAULT_TTL]
 */
export async function cacheSet(redis, shortCode, linkData, ttl = DEFAULT_TTL) {
  try {
    await redis.set(`${CACHE_PREFIX}${shortCode}`, JSON.stringify(linkData), 'EX', ttl);
  } catch (err) {
    console.error('[LRU cache] SET error:', err.message);
  }
}

/**
 * Invalidate a cached link entry.
 * @param {Redis} redis
 * @param {string} shortCode
 */
export async function cacheInvalidate(redis, shortCode) {
  try {
    await redis.del(`${CACHE_PREFIX}${shortCode}`);
  } catch (err) {
    console.error('[LRU cache] DEL error:', err.message);
  }
}
