import { Kafka } from 'kafkajs';

const kafka = new Kafka({
  clientId: 'redirect-service',
  brokers: [process.env.KAFKA_BROKER || 'kafka:9092'],
  retry: {
    initialRetryTime: 300,
    retries: 10,
  },
});

/** @type {import('kafkajs').Producer} */
let producer;

/**
 * Initialize the Kafka producer. Must be called before publishing.
 */
export async function initProducer() {
  producer = kafka.producer({
    allowAutoTopicCreation: true,
    transactionTimeout: 30000,
  });
  await producer.connect();
  console.log('[redirect-service] Kafka producer connected');
}

/**
 * Publishes a link.clicked event to Kafka asynchronously (fire-and-forget).
 * Never throws — redirect must never block on analytics.
 *
 * @param {{
 *   shortCode: string,
 *   linkId: number,
 *   userId: number,
 *   referrer: string,
 *   userAgent: string,
 *   ip: string
 * }} eventData
 */
export function publishClickEvent(eventData) {
  if (!producer) {
    console.warn('[kafka] Producer not initialized, skipping event');
    return;
  }

  const topic = process.env.KAFKA_TOPIC_CLICK || 'link.clicked';
  const message = {
    key: eventData.shortCode,
    value: JSON.stringify({
      ...eventData,
      timestamp: new Date().toISOString(),
    }),
  };

  // Fire-and-forget: no await, no blocking
  producer.send({ topic, messages: [message] })
    .then(() => console.log(`[kafka producer] 🚀 Published click event for: ${eventData.shortCode}`))
    .catch((err) => {
      console.error('[kafka] Failed to publish click event:', err.message);
    });
}

/**
 * Gracefully disconnect the producer on shutdown.
 */
export async function disconnectProducer() {
  if (producer) await producer.disconnect();
}

// Graceful shutdown hooks
process.on('SIGTERM', disconnectProducer);
process.on('SIGINT', disconnectProducer);
