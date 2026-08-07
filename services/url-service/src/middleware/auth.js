import jwt from 'jsonwebtoken';
import { pool } from '../db/migrate.js';

/**
 * Middleware: Authenticate via JWT Bearer token.
 * Attaches decoded payload to req.user on success.
 * @type {import('express').RequestHandler}
 */
export function authenticateJWT(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header' });
  }
  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired JWT token' });
  }
}

/**
 * Middleware: Authenticate via X-API-Key header.
 * Looks up the key in PostgreSQL and attaches the user to req.user.
 * @type {import('express').RequestHandler}
 */
export async function authenticateApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey) {
    return res.status(401).json({ error: 'Missing X-API-Key header' });
  }
  try {
    const result = await pool.query(
      `SELECT ak.id AS key_id, u.id AS user_id, u.email
       FROM api_keys ak
       JOIN users u ON u.id = ak.user_id
       WHERE ak.key_value = $1 AND ak.is_active = TRUE`,
      [apiKey]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid or revoked API key' });
    }
    req.user = { id: result.rows[0].user_id, email: result.rows[0].email };
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Middleware: Dual-mode auth — tries JWT first, falls back to API Key.
 * @type {import('express').RequestHandler}
 */
export async function flexibleAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (authHeader?.startsWith('Bearer ')) {
    return authenticateJWT(req, res, next);
  }
  if (req.headers['x-api-key']) {
    return authenticateApiKey(req, res, next);
  }
  return res.status(401).json({ error: 'Authentication required (JWT or X-API-Key)' });
}
