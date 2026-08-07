import { Router } from 'express';

const router = Router();

const services = [
  { name: 'url-service',       url: process.env.URL_SERVICE_URL       || 'http://url-service:3001' },
  { name: 'redirect-service',  url: process.env.REDIRECT_SERVICE_URL  || 'http://redirect-service:3002' },
  { name: 'analytics-service', url: process.env.ANALYTICS_SERVICE_URL || 'http://analytics-service:3003' },
];

/**
 * GET /health
 * Aggregates health status from all downstream services.
 */
router.get('/', async (_req, res) => {
  const checks = await Promise.allSettled(
    services.map(async ({ name, url }) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const response = await fetch(`${url}/health`, { signal: controller.signal });
        const data = await response.json();
        return { name, fetchStatus: response.ok ? 'healthy' : 'degraded', ...data };
      } catch (err) {
        return { name, fetchStatus: 'unhealthy', error: err.message };
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  const results = checks.map((c) => c.value || c.reason);
  const allHealthy = results.every((r) => r.fetchStatus === 'healthy' || r.status === 'ok');

  res.status(allHealthy ? 200 : 207).json({
    gateway: 'healthy',
    timestamp: new Date().toISOString(),
    services: results,
    overall: allHealthy ? 'healthy' : 'degraded',
  });
});

export default router;
