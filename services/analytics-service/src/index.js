import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import mongoose from 'mongoose';
import { initWebSocket } from './websocket/index.js';
import { startConsumer } from './kafka/consumer.js';
import analyticsRouter from './routes/analytics.js';

const app = express();
const httpServer = createServer(app);
const PORT = process.env.ANALYTICS_SERVICE_PORT || 3003;

app.use(cors({ origin: '*', credentials: true }));
app.use(express.json());

app.get('/health', (_req, res) => {
  const mongoStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  res.json({ status: 'ok', service: 'analytics-service', mongo: mongoStatus, timestamp: new Date().toISOString() });
});

app.use('/api/analytics', analyticsRouter);

app.use((err, _req, res, _next) => {
  console.error('[analytics-service] Error:', err.message);
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

async function start() {
  try {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://mongodb:27017/analytics_db');
    console.log('[analytics-service] MongoDB connected');

    const io = initWebSocket(httpServer);

    await startConsumer(io);

    httpServer.listen(PORT, () => {
      console.log(`[analytics-service] Listening on port ${PORT} (HTTP + WebSocket)`);
    });
  } catch (err) {
    console.error('[analytics-service] Startup failed:', err);
    process.exit(1);
  }
}

start();
