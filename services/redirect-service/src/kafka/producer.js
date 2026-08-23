import { Kafka } from 'kafkajs';

const KAFKA_ENABLED = !!process.env.KAFKA_BROKER && process.env.KAFKA_BROKER !== 'kafka:9092' || process.env.KAFKA_ENABLED === 'true';

let kafka, producer;

if (KAFKA_ENABLED) {
  const kafkaConfig = {
    clientId: 'redirect-service',
    brokers: [process.env.KAFKA_BROKER],
    retry: { initialRetryTime: 300, retries: 10 },
  };
  if (process.env.KAFKA_USERNAME) {
    kafkaConfig.ssl = true;
    kafkaConfig.sasl = {
      mechanism: 'scram-sha-256',
      username: process.env.KAFKA_USERNAME,
      password: process.env.KAFKA_PASSWORD,
    };
  }
  kafka = new Kafka(kafkaConfig);
}

/**
 * Initialize the Kafka producer. Must be called before publishing.
 */
export async function initProducer() {
  if (!KAFKA_ENABLED) {
    console.log('[redirect-service] Kafka disabled — using direct HTTP fallback for analytics');
    return;
  }
  producer = kafka.producer({ allowAutoTopicCreation: true, transactionTimeout: 30000 });
  await producer.connect();
  console.log('[redirect-service] Kafka producer connected');
}

/**
 * Publishes a link.clicked event to Kafka or falls back to direct HTTP.
 * Never throws — redirect must never block on analytics.
 */
export function publishClickEvent(eventData) {
  const analyticsUrl = process.env.ANALYTICS_SERVICE_URL || 'http://analytics-service:3003';
  const topic = process.env.KAFKA_TOPIC_CLICK || 'link.clicked';
  const payload = { ...eventData, timestamp: new Date().toISOString() };

  if (!KAFKA_ENABLED || !producer) {
    // Fallback: fire-and-forget HTTP POST to analytics service
    fetch(`${analyticsUrl}/api/analytics/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch((err) => console.warn('[analytics fallback] HTTP ingest failed:', err.message));
    return;
  }

  // Kafka path
  const message = { key: eventData.shortCode, value: JSON.stringify(payload) };
  producer.send({ topic, messages: [message] })
    .then(() => console.log(`[kafka producer] 🚀 Published click event for: ${eventData.shortCode}`))
    .catch((err) => console.error('[kafka] Failed to publish click event:', err.message));
}

export async function disconnectProducer() {
  if (producer) await producer.disconnect();
}

process.on('SIGTERM', disconnectProducer);
process.on('SIGINT', disconnectProducer);
