import { Router } from 'express';
import { cacheGet, cacheSet } from '../cache/lru.js';
import { createSlidingWindowLimiter } from '../middleware/slidingWindowRateLimit.js';
import { publishClickEvent } from '../kafka/producer.js';

/**
 * Creates the redirect router with injected dependencies.
 * @param {import('pg').Pool} pool
 * @param {import('ioredis').Redis} redis
 * @returns {import('express').Router}
 */
export function createRedirectRouter(pool, redis) {
  const router = Router();
  const rateLimiter = createSlidingWindowLimiter(redis, { windowMs: 60_000, max: 100 });

  /**
   * GET /:shortCode
   * The hot path: resolve short link and redirect.
   * Priority: Rate limit → Redis Cache → PostgreSQL → Kafka event → 302 Redirect
   */
  router.get('/:shortCode', rateLimiter, async (req, res, next) => {
    const { shortCode } = req.params;

    // Ignore common browser requests that aren't short codes
    if (['favicon.ico', 'robots.txt', 'sitemap.xml'].includes(shortCode)) {
      return res.status(404).end();
    }

    try {
      // 1. Check Redis LRU cache first
      let link = await cacheGet(redis, shortCode);

      // 2. Cache miss — query PostgreSQL
      if (!link) {
        const result = await pool.query(
          `SELECT id, user_id, original_url, short_code, custom_alias,
                  campaign_source, campaign_medium, campaign_name,
                  expires_at, is_active
           FROM links
           WHERE (short_code = $1 OR custom_alias = $1)
           ORDER BY is_active DESC, created_at DESC
           LIMIT 1`,
          [shortCode]
        );

        if (result.rows.length === 0) {
          return res.status(404).json({ error: `Short link '${shortCode}' not found` });
        }

        link = result.rows[0];

        // Cache for 1 hour (inactive/expired links cached for 60s to avoid DB hammering)
        const ttl = link.is_active ? 3600 : 60;
        await cacheSet(redis, shortCode, link, ttl);
      }

      // 3. Check if link is active (soft-deleted)
      if (!link.is_active) {
        return res.status(410).json({
          error: 'Gone — this link has been deleted',
          shortCode,
        });
      }

      // 4. Check expiry
      if (link.expires_at && new Date(link.expires_at) < new Date()) {
        return res.status(410).json({
          error: 'Gone — this link has expired',
          shortCode,
          expiredAt: link.expires_at,
        });
      }

      // 5. Build destination URL — append UTM parameters if campaign tags exist
      let destinationUrl = link.original_url;
      if (link.campaign_source || link.campaign_medium || link.campaign_name) {
        const url = new URL(destinationUrl);
        if (link.campaign_source) url.searchParams.set('utm_source', link.campaign_source);
        if (link.campaign_medium) url.searchParams.set('utm_medium', link.campaign_medium);
        if (link.campaign_name) url.searchParams.set('utm_campaign', link.campaign_name);
        destinationUrl = url.toString();
      }

      // 6. Fire-and-forget Kafka event — NEVER block redirect on this
      publishClickEvent({
        shortCode: link.short_code,
        linkId: link.id,
        userId: link.user_id,
        referrer: req.get('Referrer') || req.get('Referer') || '',
        userAgent: req.get('User-Agent') || '',
        ip: req.ip || req.connection?.remoteAddress || '',
      });

      // 7. Async increment click count in DB (non-blocking)
      pool.query('UPDATE links SET click_count = click_count + 1 WHERE id = $1', [link.id])
        .catch((err) => console.error('[redirect] Failed to update click_count:', err.message));

      // 8. 302 Redirect — the fast path
      return res.redirect(302, destinationUrl);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
