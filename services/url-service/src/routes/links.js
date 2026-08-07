import { Router } from 'express';
import { pool } from '../db/migrate.js';
import { generateShortCode } from '../utils/base62.js';
import { flexibleAuth } from '../middleware/auth.js';

const router = Router();

// All link routes require authentication
router.use(flexibleAuth);

/**
 * POST /api/links
 * Create a new shortened link. Supports custom alias, campaign UTM tags, and expiry.
 */
router.post('/', async (req, res, next) => {
  try {
    const {
      originalUrl,
      customAlias,
      campaignSource,
      campaignMedium,
      campaignName,
      expiresAt,
    } = req.body;

    if (!originalUrl) {
      return res.status(400).json({ error: 'originalUrl is required' });
    }

    // Validate URL
    try {
      new URL(originalUrl);
    } catch {
      return res.status(400).json({ error: 'originalUrl must be a valid URL' });
    }

    // Validate custom alias format
    if (customAlias && !/^[a-zA-Z0-9_-]{2,50}$/.test(customAlias)) {
      return res.status(400).json({
        error: 'customAlias must be 2–50 alphanumeric characters, hyphens, or underscores',
      });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Check alias uniqueness
      if (customAlias) {
        const existing = await client.query(
          'SELECT id FROM links WHERE (custom_alias = $1 OR short_code = $1) AND is_active = TRUE',
          [customAlias.toLowerCase()]
        );
        if (existing.rows.length > 0) {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'Custom alias already in use' });
        }
      }

      // Insert with a placeholder short_code first to get the auto-incremented id
      const insertResult = await client.query(
        `INSERT INTO links
           (user_id, original_url, short_code, custom_alias,
            campaign_source, campaign_medium, campaign_name, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          req.user.id,
          originalUrl,
          customAlias ? customAlias.toLowerCase() : `tmp_${Date.now()}`,
          customAlias ? customAlias.toLowerCase() : null,
          campaignSource || null,
          campaignMedium || null,
          campaignName || null,
          expiresAt || null,
        ]
      );

      const link = insertResult.rows[0];

      // Generate Base62 short code from ID if no custom alias
      if (!customAlias) {
        const shortCode = generateShortCode(link.id);
        const updateResult = await client.query(
          'UPDATE links SET short_code = $1 WHERE id = $2 RETURNING *',
          [shortCode, link.id]
        );
        Object.assign(link, updateResult.rows[0]);
      }

      await client.query('COMMIT');

      res.status(201).json({
        message: 'Link created successfully',
        link: formatLink(link),
      });
    } catch (innerErr) {
      await client.query('ROLLBACK');
      throw innerErr;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/links
 * List all links for the authenticated user with pagination.
 */
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 20);
    const offset = (page - 1) * limit;

    const [linksResult, countResult] = await Promise.all([
      pool.query(
        `SELECT * FROM links WHERE user_id = $1 AND is_active = TRUE
         ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        [req.user.id, limit, offset]
      ),
      pool.query(
        'SELECT COUNT(*) FROM links WHERE user_id = $1 AND is_active = TRUE',
        [req.user.id]
      ),
    ]);

    const total = parseInt(countResult.rows[0].count);
    res.json({
      links: linksResult.rows.map(formatLink),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/links/:id
 * Get a single link by ID.
 */
router.get('/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT * FROM links WHERE id = $1 AND user_id = $2 AND is_active = TRUE',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Link not found' });
    }
    res.json({ link: formatLink(result.rows[0]) });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/links/:id
 * Update a link's destination URL, expiry, or campaign tags.
 */
router.put('/:id', async (req, res, next) => {
  try {
    const { originalUrl, campaignSource, campaignMedium, campaignName, expiresAt } = req.body;

    if (originalUrl) {
      try { new URL(originalUrl); } catch {
        return res.status(400).json({ error: 'originalUrl must be a valid URL' });
      }
    }

    const result = await pool.query(
      `UPDATE links SET
         original_url    = COALESCE($1, original_url),
         campaign_source = COALESCE($2, campaign_source),
         campaign_medium = COALESCE($3, campaign_medium),
         campaign_name   = COALESCE($4, campaign_name),
         expires_at      = COALESCE($5::timestamptz, expires_at)
       WHERE id = $6 AND user_id = $7 AND is_active = TRUE
       RETURNING *`,
      [
        originalUrl || null,
        campaignSource || null,
        campaignMedium || null,
        campaignName || null,
        expiresAt || null,
        req.params.id,
        req.user.id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Link not found' });
    }
    res.json({ message: 'Link updated', link: formatLink(result.rows[0]) });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/links/:id
 * Soft-delete a link (redirects will return 410 Gone).
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      'UPDATE links SET is_active = FALSE WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Link not found' });
    }
    res.json({ message: 'Link deleted — any existing short URLs will return 410 Gone' });
  } catch (err) {
    next(err);
  }
});

/**
 * Format a raw DB row into a clean API response object.
 * @param {object} row
 */
function formatLink(row) {
  return {
    id: row.id,
    originalUrl: row.original_url,
    shortCode: row.short_code,
    customAlias: row.custom_alias,
    shortUrl: `${process.env.BASE_URL || 'http://localhost:3000'}/${row.short_code}`,
    campaign: {
      source: row.campaign_source,
      medium: row.campaign_medium,
      name: row.campaign_name,
    },
    expiresAt: row.expires_at,
    clickCount: row.click_count,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export default router;
