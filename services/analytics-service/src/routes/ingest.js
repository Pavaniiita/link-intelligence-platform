/**
 * HTTP Ingest Route — Kafka-free fallback for cloud deployments.
 * The redirect-service POSTs click events here directly when Kafka is disabled.
 */
import { Router } from 'express';
import { ClickEvent } from '../db/models/ClickEvent.js';
import { LinkAnalytics } from '../db/models/LinkAnalytics.js';

const router = Router();

function extractDomain(url) {
  try { return new URL(url).hostname.replace('www.', ''); }
  catch { return url?.slice(0, 50) || 'direct'; }
}

function extractBrowserFamily(ua = '') {
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/Chrome/i.test(ua)) return 'Chrome';
  if (/Firefox/i.test(ua)) return 'Firefox';
  if (/Safari/i.test(ua)) return 'Safari';
  return 'Other';
}

router.post('/', async (req, res) => {
  const { shortCode, linkId, userId, referrer, userAgent, ip, timestamp } = req.body;
  if (!shortCode || !linkId) return res.status(400).json({ error: 'shortCode and linkId are required' });

  try {
    await ClickEvent.create({
      linkId, shortCode, userId,
      referrer: referrer || '',
      userAgent: userAgent || '',
      ip: ip || '',
      timestamp: timestamp ? new Date(timestamp) : new Date(),
    });

    const today = new Date(timestamp || Date.now()).toISOString().slice(0, 10);
    const analytics = await LinkAnalytics.findOneAndUpdate(
      { linkId },
      {
        $setOnInsert: { shortCode, userId },
        $inc: { totalClicks: 1 },
        $set: { lastClickedAt: new Date(timestamp || Date.now()) },
      },
      { upsert: true, new: true }
    );

    const dayIndex = analytics.clicksByDay.findIndex((d) => d.date === today);
    if (dayIndex >= 0) { analytics.clicksByDay[dayIndex].count += 1; }
    else { analytics.clicksByDay.push({ date: today, count: 1 }); }
    if (analytics.clicksByDay.length > 30) {
      analytics.clicksByDay.sort((a, b) => a.date.localeCompare(b.date));
      analytics.clicksByDay = analytics.clicksByDay.slice(-30);
    }

    if (referrer) {
      const domain = extractDomain(referrer);
      const ri = analytics.topReferrers.findIndex((r) => r.referrer === domain);
      if (ri >= 0) analytics.topReferrers[ri].count += 1;
      else analytics.topReferrers.push({ referrer: domain, count: 1 });
      analytics.topReferrers.sort((a, b) => b.count - a.count);
      analytics.topReferrers = analytics.topReferrers.slice(0, 10);
    }

    const uaFamily = extractBrowserFamily(userAgent);
    const ui = analytics.topUserAgents.findIndex((u) => u.userAgent === uaFamily);
    if (ui >= 0) analytics.topUserAgents[ui].count += 1;
    else analytics.topUserAgents.push({ userAgent: uaFamily, count: 1 });
    analytics.topUserAgents.sort((a, b) => b.count - a.count);
    analytics.topUserAgents = analytics.topUserAgents.slice(0, 10);

    await analytics.save();

    // Emit real-time WebSocket update
    const io = req.app.get('io');
    if (io) {
      io.to(`link:${linkId}`).emit('analytics-update', {
        linkId, shortCode,
        totalClicks: analytics.totalClicks,
        clicksByDay: analytics.clicksByDay.slice(-7),
        topReferrers: analytics.topReferrers,
        lastClickedAt: analytics.lastClickedAt,
      });
    }

    console.log(`[http ingest] ✅ Processed click for: ${shortCode}`);
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('[http ingest] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

export default router;
