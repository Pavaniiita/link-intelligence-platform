import express from 'express';
import cors from 'cors';
import { runMigrations } from './db/migrate.js';
import usersRouter from './routes/users.js';
import linksRouter from './routes/links.js';

const app = express();
const PORT = process.env.URL_SERVICE_PORT || 3001;

app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'url-service', timestamp: new Date().toISOString() });
});

app.use('/api/users', usersRouter);
app.use('/api/links', linksRouter);

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('[url-service] Error:', err.message);
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

async function start() {
  try {
    await runMigrations();
    app.listen(PORT, () => {
      console.log(`[url-service] Listening on port ${PORT}`);
    });
  } catch (err) {
    console.error('[url-service] Startup failed:', err);
    process.exit(1);
  }
}

start();
