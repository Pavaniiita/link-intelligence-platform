import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { ClickEvent } from '../db/models/ClickEvent.js';
import { LinkAnalytics } from '../db/models/LinkAnalytics.js';

const router = Router();

/**
 * Middleware: Flexible auth (JWT or unauthenticated for internal use).
 */
function authenticate(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    req.user = jwt.verify(authHeader.slice(7), process.env.JWT_ACCESS_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

router.use(authenticate);

/**
 * GET /api/analytics/dashboard
 * User-level summary: total links, total clicks, top 5 performing links.
 */
router.get('/dashboard', async (req, res, next) => {
  try {
    const userId = req.user.id;

    const [totalLinksResult, summaryResult] = await Promise.all([
      LinkAnalytics.countDocuments({ userId }),
      LinkAnalytics.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            totalClicks: { $sum: '$totalClicks' },
          },
        },
      ]),
    ]);

    const topLinks = await LinkAnalytics.find({ userId })
      .sort({ totalClicks: -1 })
      .limit(5)
      .select('linkId shortCode totalClicks lastClickedAt');

    res.json({
      totalLinks: totalLinksResult,
      totalClicks: summaryResult[0]?.totalClicks || 0,
      topLinks,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/analytics/links/:linkId
 * Full aggregated analytics for a specific link.
 */
router.get('/links/:linkId', async (req, res, next) => {
  try {
    const analytics = await LinkAnalytics.findOne({
      linkId: Number(req.params.linkId),
      userId: req.user.id,
    });

    if (!analytics) {
      return res.status(404).json({ error: 'No analytics found for this link' });
    }

    res.json({ analytics });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/analytics/links/:linkId/timeseries
 * Time-series click data for charting.
 * Query params: period=7d|30d|all, granularity=daily|hourly
 */
router.get('/links/:linkId/timeseries', async (req, res, next) => {
  try {
    const linkId = Number(req.params.linkId);
    const period = req.query.period || '7d';
    const granularity = req.query.granularity || 'daily';

    const daysMap = { '7d': 7, '30d': 30, 'all': 365 };
    const days = daysMap[period] || 7;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const groupId = granularity === 'hourly'
      ? { date: { $dateToString: { format: '%Y-%m-%dT%H:00', date: '$timestamp' } } }
      : { date: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } } };

    const series = await ClickEvent.aggregate([
      { $match: { linkId, userId: req.user.id, timestamp: { $gte: since } } },
      { $group: { _id: groupId, clicks: { $sum: 1 } } },
      { $sort: { '_id.date': 1 } },
      { $project: { _id: 0, date: '$_id.date', clicks: 1 } },
    ]);

    res.json({ linkId, period, granularity, series });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/analytics/links/:linkId/clicks
 * Paginated raw click events for a link.
 */
router.get('/links/:linkId/clicks', async (req, res, next) => {
  try {
    const linkId = Number(req.params.linkId);
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 20);
    const skip = (page - 1) * limit;

    const [events, total] = await Promise.all([
      ClickEvent.find({ linkId, userId: req.user.id })
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .select('-_id shortCode referrer userAgent ip timestamp'),
      ClickEvent.countDocuments({ linkId, userId: req.user.id }),
    ]);

    res.json({
      events,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
