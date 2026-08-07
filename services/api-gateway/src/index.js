import express from 'express';
import cors from 'cors';
import proxy from 'express-http-proxy';
import swaggerUi from 'swagger-ui-express';
import { buildSwaggerSpec } from './swagger.js';
import { globalRateLimiter } from './middleware/rateLimiter.js';
import healthRouter from './routes/health.js';

const app = express();
const PORT = process.env.GATEWAY_PORT || 3000;

// ── Middleware ────────────────────────────────────────────────────────────────
app.set('trust proxy', 1); // Trust proxy headers for correct IP detection
app.use(cors({ origin: '*', credentials: true }));
app.use(express.json()); // Restored because express-http-proxy handles it well
app.use(globalRateLimiter);

// ── Swagger Docs ──────────────────────────────────────────────────────────────
const swaggerSpec = buildSwaggerSpec();
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: `
    .swagger-ui .topbar { background: #1a1a2e; }
    .swagger-ui .topbar-wrapper .link { color: #6366f1; }
  `,
  customSiteTitle: 'Link Intelligence API',
}));

// ── Health ────────────────────────────────────────────────────────────────────
app.use('/health', healthRouter);
app.get('/', (_req, res) => {
  res.json({
    service: 'api-gateway',
    version: '1.0.0',
    docs: '/api/docs',
    health: '/health',
  });
});

// ── Proxy configurations ──────────────────────────────────────────────────────
const urlServiceUrl = process.env.URL_SERVICE_URL || 'http://url-service:3001';
const analyticsServiceUrl = process.env.ANALYTICS_SERVICE_URL || 'http://analytics-service:3003';
const redirectServiceUrl = process.env.REDIRECT_SERVICE_URL || 'http://redirect-service:3002';

const proxyOptions = {
  proxyErrorHandler: function(err, res, next) {
    console.error('[gateway] Proxy error:', err.message);
    res.status(502).json({ error: 'Service unavailable' });
  }
};

app.use('/api/users', proxy(urlServiceUrl, { ...proxyOptions, proxyReqPathResolver: req => '/api/users' + req.url }));
app.use('/api/links', proxy(urlServiceUrl, { ...proxyOptions, proxyReqPathResolver: req => '/api/links' + req.url }));
app.use('/api/analytics', proxy(analyticsServiceUrl, { ...proxyOptions, proxyReqPathResolver: req => '/api/analytics' + req.url }));

// ── Proxy: Redirect (short link resolution) ────────────────────────────────────
// Must come LAST — catch-all for /:shortCode
app.use('/:shortCode', proxy(redirectServiceUrl, { 
  ...proxyOptions, 
  proxyReqPathResolver: req => req.originalUrl,
  skipToNextHandlerFilter: function(proxyRes) {
    return proxyRes.statusCode === 404; // Allow next to handle 404s if needed
  }
}));

// ── Global Error Handler ──────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('[gateway] Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal gateway error' });
});

app.listen(PORT, () => {
  console.log(`[api-gateway] Listening on port ${PORT}`);
  console.log(`[api-gateway] Swagger docs: http://localhost:${PORT}/api/docs`);
});
