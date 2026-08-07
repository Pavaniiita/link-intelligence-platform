import express from 'express';
import cors from 'cors';
import { createPool } from './db/pool.js';
import { createRedirectRouter } from './routes/redirect.js';
import { initProducer } from './kafka/producer.js';
import { createRedisClient } from './cache/lru.js';

const app = express();
const PORT = process.env.REDIRECT_SERVICE_PORT || 3002;

app.use(cors());
app.use(express.json());

app.set('trust proxy', 1);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'redirect-service', timestamp: new Date().toISOString() });
});

async function start() {
  try {
    const pool = createPool();
    const redis = createRedisClient();
    await initProducer();

    app.use('/', createRedirectRouter(pool, redis));

    // Global error handler
    app.use((err, _req, res, _next) => {
      console.error('[redirect-service] Error:', err.message);
      res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
    });

    app.listen(PORT, () => {
      console.log(`[redirect-service] Listening on port ${PORT}`);
    });
  } catch (err) {
    console.error('[redirect-service] Startup failed:', err);
    process.exit(1);
  }
}

start();
