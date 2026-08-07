import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../db/migrate.js';
import { flexibleAuth } from '../middleware/auth.js';

const router = Router();

/**
 * POST /api/users/register
 * Register a new user account. Auto-generates the first API key.
 */
router.post('/register', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const apiKey = `lk_${uuidv4().replace(/-/g, '')}`;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const userResult = await client.query(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, created_at',
        [email.toLowerCase(), passwordHash]
      );
      const user = userResult.rows[0];

      await client.query(
        'INSERT INTO api_keys (user_id, key_value, key_label) VALUES ($1, $2, $3)',
        [user.id, apiKey, 'Default']
      );
      await client.query('COMMIT');

      res.status(201).json({
        message: 'Account created successfully',
        user: { id: user.id, email: user.email, createdAt: user.created_at },
        apiKey, // shown ONCE — user should save this
      });
    } catch (innerErr) {
      await client.query('ROLLBACK');
      if (innerErr.code === '23505') {
        return res.status(409).json({ error: 'Email already registered' });
      }
      throw innerErr;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/users/login
 * Authenticate and receive JWT access + refresh tokens.
 */
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const result = await pool.query(
      'SELECT id, email, password_hash FROM users WHERE email = $1',
      [email.toLowerCase()]
    );
    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const payload = { id: user.id, email: user.email };
    const accessToken = jwt.sign(payload, process.env.JWT_ACCESS_SECRET, {
      expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m',
    });
    const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET, {
      expiresIn: process.env.JWT_REFRESH_EXPIRES || '7d',
    });

    res.json({ accessToken, refreshToken, user: { id: user.id, email: user.email } });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/users/refresh
 * Exchange a valid refresh token for a new access token.
 */
router.post('/refresh', (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return res.status(400).json({ error: 'refreshToken is required' });
  try {
    const payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const accessToken = jwt.sign(
      { id: payload.id, email: payload.email },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: process.env.JWT_ACCESS_EXPIRES || '15m' }
    );
    res.json({ accessToken });
  } catch {
    res.status(401).json({ error: 'Invalid or expired refresh token' });
  }
});

/**
 * GET /api/users/me
 * Get current user profile + API keys list.
 */
router.get('/me', flexibleAuth, async (req, res, next) => {
  try {
    const keysResult = await pool.query(
      'SELECT id, key_label, is_active, created_at FROM api_keys WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({
      user: { id: req.user.id, email: req.user.email },
      apiKeys: keysResult.rows,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/users/api-keys
 * Generate an additional API key with a label.
 */
router.post('/api-keys', flexibleAuth, async (req, res, next) => {
  try {
    const { label = 'Unnamed Key' } = req.body;
    const apiKey = `lk_${uuidv4().replace(/-/g, '')}`;
    const result = await pool.query(
      'INSERT INTO api_keys (user_id, key_value, key_label) VALUES ($1, $2, $3) RETURNING id, key_label, created_at',
      [req.user.id, apiKey, label]
    );
    res.status(201).json({ ...result.rows[0], key: apiKey });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/users/api-keys/:id
 * Revoke (soft-delete) an API key by ID.
 */
router.delete('/api-keys/:id', flexibleAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      'UPDATE api_keys SET is_active = FALSE WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'API key not found or not yours' });
    }
    res.json({ message: 'API key revoked successfully' });
  } catch (err) {
    next(err);
  }
});

export default router;
