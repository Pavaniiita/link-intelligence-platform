import { Kafka } from 'kafkajs';
import { ClickEvent } from '../db/models/ClickEvent.js';
import { LinkAnalytics } from '../db/models/LinkAnalytics.js';

// Build Kafka config — supports plain (local Docker) and SASL/SSL (Upstash / cloud)
const kafkaConfig = {
  clientId: 'analytics-service',
  brokers: [process.env.KAFKA_BROKER || 'kafka:9092'],
  retry: { initialRetryTime: 500, retries: 15 },
};

if (process.env.KAFKA_USERNAME) {
  kafkaConfig.ssl = true;
  kafkaConfig.sasl = {
    mechanism: 'scram-sha-256',
    username: process.env.KAFKA_USERNAME,
    password: process.env.KAFKA_PASSWORD,
  };
}

const kafka = new Kafka(kafkaConfig);

const consumer = kafka.consumer({ groupId: 'link-analytics-group' });

/**
 * Starts the Kafka consumer and processes link.clicked events.
 * On each event: persists raw ClickEvent + upserts LinkAnalytics aggregation.
 * Then emits a real-time WebSocket update to subscribers.
 *
 * @param {import('socket.io').Server} io
 */
export async function startConsumer(io) {
  await consumer.connect();
  console.log('[analytics-service] Kafka consumer connected');

  await consumer.subscribe({
    topic: process.env.KAFKA_TOPIC_CLICK || 'link.clicked',
    fromBeginning: false,
  });

  await consumer.run({
    eachMessage: async ({ message }) => {
      let event;
      try {
        event = JSON.parse(message.value.toString());
      } catch {
        console.warn('[kafka consumer] Failed to parse message, skipping');
        return;
      }

      try {
        await processClickEvent(event, io);
        console.log(`[kafka consumer] 📥 Successfully processed click for: ${event.shortCode}`);
      } catch (err) {
        console.error('[kafka consumer] Failed to process event:', err.message, event);
      }
    },
  });
}

/**
 * Process a single click event:
 * 1. Persist raw ClickEvent document.
 * 2. Upsert LinkAnalytics aggregation.
 * 3. Emit real-time update via Socket.io.
 *
 * @param {object} event
 * @param {import('socket.io').Server} io
 */
async function processClickEvent(event, io) {
  const { shortCode, linkId, userId, referrer, userAgent, ip, timestamp } = event;

  // 1. Persist raw click event
  await ClickEvent.create({
    linkId,
    shortCode,
    userId,
    referrer: referrer || '',
    userAgent: userAgent || '',
    ip: ip || '',
    timestamp: timestamp ? new Date(timestamp) : new Date(),
  });

  // 2. Upsert aggregated analytics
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

  // Update daily bucket
  const dayIndex = analytics.clicksByDay.findIndex((d) => d.date === today);
  if (dayIndex >= 0) {
    analytics.clicksByDay[dayIndex].count += 1;
  } else {
    analytics.clicksByDay.push({ date: today, count: 1 });
    // Keep only last 30 days
    if (analytics.clicksByDay.length > 30) {
      analytics.clicksByDay.sort((a, b) => a.date.localeCompare(b.date));
      analytics.clicksByDay = analytics.clicksByDay.slice(-30);
    }
  }

  // Update top referrers (keep top 10)
  if (referrer) {
    const refDomain = extractDomain(referrer);
    const refIndex = analytics.topReferrers.findIndex((r) => r.referrer === refDomain);
    if (refIndex >= 0) {
      analytics.topReferrers[refIndex].count += 1;
    } else {
      analytics.topReferrers.push({ referrer: refDomain, count: 1 });
    }
    analytics.topReferrers.sort((a, b) => b.count - a.count);
    analytics.topReferrers = analytics.topReferrers.slice(0, 10);
  }

  // Update top user agents (simplified: browser family)
  const uaFamily = extractBrowserFamily(userAgent || '');
  const uaIndex = analytics.topUserAgents.findIndex((u) => u.userAgent === uaFamily);
  if (uaIndex >= 0) {
    analytics.topUserAgents[uaIndex].count += 1;
  } else {
    analytics.topUserAgents.push({ userAgent: uaFamily, count: 1 });
  }
  analytics.topUserAgents.sort((a, b) => b.count - a.count);
  analytics.topUserAgents = analytics.topUserAgents.slice(0, 10);

  await analytics.save();

  // 3. Emit real-time update to WebSocket room for this link
  io.to(`link:${linkId}`).emit('analytics-update', {
    linkId,
    shortCode,
    totalClicks: analytics.totalClicks,
    clicksByDay: analytics.clicksByDay.slice(-7), // Last 7 days for live chart
    topReferrers: analytics.topReferrers,
    lastClickedAt: analytics.lastClickedAt,
  });
}

/**
 * Extracts a clean domain from a referrer URL.
 * @param {string} url
 * @returns {string}
 */
function extractDomain(url) {
  try {
    return new URL(url).hostname.replace('www.', '');
  } catch {
    return url.slice(0, 50) || 'direct';
  }
}

/**
 * Extracts a simplified browser family label from a User-Agent string.
 * @param {string} ua
 * @returns {string}
 */
function extractBrowserFamily(ua) {
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/Chrome/i.test(ua)) return 'Chrome';
  if (/Firefox/i.test(ua)) return 'Firefox';
  if (/Safari/i.test(ua)) return 'Safari';
  if (/MSIE|Trident/i.test(ua)) return 'IE';
  if (/curl/i.test(ua)) return 'curl';
  if (/PostmanRuntime/i.test(ua)) return 'Postman';
  return 'Other';
}

process.on('SIGTERM', () => consumer.disconnect());
process.on('SIGINT', () => consumer.disconnect());
