/**
 * Swagger/OpenAPI specification builder for the API Gateway.
 * Documents all endpoints across all microservices.
 */
export function buildSwaggerSpec() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'Link Intelligence & Campaign Management API',
      version: '1.0.0',
      description: `
## Distributed Microservices Platform

A production-grade URL shortening and analytics platform with:
- 🔗 **URL Management** — Create, manage, and expire short links
- 📊 **Real-time Analytics** — Live click tracking via WebSocket
- 🔐 **Dual Auth** — JWT Bearer tokens or API Keys
- 🚀 **High-throughput** — Redis LRU cache + Kafka event streaming

### Authentication
Use either **JWT Bearer token** (from \`/api/users/login\`) or **X-API-Key** header.
      `,
      contact: { name: 'API Support', email: 'support@linkplatform.io' },
    },
    servers: [{ url: 'http://localhost:3000', description: 'Local Development (via API Gateway)' }],
    components: {
      securitySchemes: {
        BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        ApiKeyAuth: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            email: { type: 'string', format: 'email' },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
        Link: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            originalUrl: { type: 'string', format: 'uri' },
            shortCode: { type: 'string', example: 'aB3xK7m' },
            customAlias: { type: 'string', example: 'my-campaign' },
            shortUrl: { type: 'string', format: 'uri' },
            campaign: {
              type: 'object',
              properties: {
                source: { type: 'string' },
                medium: { type: 'string' },
                name: { type: 'string' },
              },
            },
            expiresAt: { type: 'string', format: 'date-time', nullable: true },
            clickCount: { type: 'integer' },
            isActive: { type: 'boolean' },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
        Error: {
          type: 'object',
          properties: { error: { type: 'string' } },
        },
      },
    },
    security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
    tags: [
      { name: 'Auth', description: 'User registration, login, and token management' },
      { name: 'Links', description: 'URL shortening and link management' },
      { name: 'Analytics', description: 'Click tracking and campaign metrics' },
      { name: 'System', description: 'Health and system endpoints' },
    ],
    paths: {
      '/api/users/register': {
        post: {
          tags: ['Auth'],
          summary: 'Register a new user',
          security: [],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', minLength: 8 },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: 'User created — API key returned once' },
            409: { description: 'Email already registered' },
          },
        },
      },
      '/api/users/login': {
        post: {
          tags: ['Auth'],
          summary: 'Login and get JWT tokens',
          security: [],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            200: { description: 'Returns accessToken, refreshToken, and user object' },
            401: { description: 'Invalid credentials' },
          },
        },
      },
      '/api/users/refresh': {
        post: {
          tags: ['Auth'],
          summary: 'Refresh access token',
          security: [],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['refreshToken'],
                  properties: { refreshToken: { type: 'string' } },
                },
              },
            },
          },
          responses: { 200: { description: 'New accessToken issued' } },
        },
      },
      '/api/users/me': {
        get: {
          tags: ['Auth'],
          summary: 'Get current user profile and API keys',
          responses: { 200: { description: 'User profile with API keys list' } },
        },
      },
      '/api/users/api-keys': {
        post: {
          tags: ['Auth'],
          summary: 'Generate a new API key',
          requestBody: {
            content: {
              'application/json': {
                schema: { type: 'object', properties: { label: { type: 'string' } } },
              },
            },
          },
          responses: { 201: { description: 'New API key created — shown once' } },
        },
      },
      '/api/links': {
        post: {
          tags: ['Links'],
          summary: 'Create a shortened link',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['originalUrl'],
                  properties: {
                    originalUrl: { type: 'string', format: 'uri' },
                    customAlias: { type: 'string', example: 'my-promo' },
                    campaignSource: { type: 'string', example: 'newsletter' },
                    campaignMedium: { type: 'string', example: 'email' },
                    campaignName: { type: 'string', example: 'summer-sale' },
                    expiresAt: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: 'Link created with shortCode and shortUrl' },
            409: { description: 'Custom alias already in use' },
          },
        },
        get: {
          tags: ['Links'],
          summary: 'List all links (paginated)',
          parameters: [
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
          ],
          responses: { 200: { description: 'Paginated list of links' } },
        },
      },
      '/api/links/{id}': {
        get: {
          tags: ['Links'],
          summary: 'Get a link by ID',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { 200: { description: 'Link detail' }, 404: { description: 'Not found' } },
        },
        put: {
          tags: ['Links'],
          summary: 'Update a link',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { 200: { description: 'Updated link' } },
        },
        delete: {
          tags: ['Links'],
          summary: 'Delete a link (redirects return 410 Gone)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { 200: { description: 'Link soft-deleted' } },
        },
      },
      '/{shortCode}': {
        get: {
          tags: ['Links'],
          summary: 'Resolve and redirect a short link',
          security: [],
          parameters: [{ name: 'shortCode', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            302: { description: 'Redirect to original URL (with UTM params if campaign set)' },
            404: { description: 'Short link not found' },
            410: { description: 'Gone — link deleted or expired' },
            429: { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/analytics/dashboard': {
        get: {
          tags: ['Analytics'],
          summary: 'User-level analytics dashboard summary',
          responses: { 200: { description: 'Total links, total clicks, top 5 links' } },
        },
      },
      '/api/analytics/links/{linkId}': {
        get: {
          tags: ['Analytics'],
          summary: 'Full analytics for a specific link',
          parameters: [{ name: 'linkId', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { 200: { description: 'Aggregated analytics including daily clicks, top referrers' } },
        },
      },
      '/api/analytics/links/{linkId}/timeseries': {
        get: {
          tags: ['Analytics'],
          summary: 'Time-series click data for charts',
          parameters: [
            { name: 'linkId', in: 'path', required: true, schema: { type: 'integer' } },
            { name: 'period', in: 'query', schema: { type: 'string', enum: ['7d', '30d', 'all'], default: '7d' } },
            { name: 'granularity', in: 'query', schema: { type: 'string', enum: ['daily', 'hourly'], default: 'daily' } },
          ],
          responses: { 200: { description: 'Date-indexed click series data' } },
        },
      },
      '/health': {
        get: {
          tags: ['System'],
          summary: 'Aggregated health status of all services',
          security: [],
          responses: { 200: { description: 'All services healthy' }, 207: { description: 'One or more services degraded' } },
        },
      },
    },
  };
}
