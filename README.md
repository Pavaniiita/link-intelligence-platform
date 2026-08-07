# Distributed Link Intelligence & Campaign Management Platform

> Production-grade microservices platform for URL shortening, real-time analytics, and campaign tracking.

## Architecture

```
API Gateway (:3000)
├── URL Service (:3001)       — Node.js + PostgreSQL
├── Redirect Service (:3002)  — Node.js + Redis LRU + Kafka
├── Analytics Service (:3003) — Node.js + MongoDB + Kafka Consumer + Socket.io
└── React Dashboard (:5173)   — Vite + React 19 + Recharts
```

Infrastructure: PostgreSQL · Redis · MongoDB · Apache Kafka · Zookeeper · Kafdrop

---

## Quick Start

### 1. Prerequisites
- Docker Desktop (≥4GB RAM for Kafka)
- Node.js 20+ (for local dev)

### 2. Start everything with Docker Compose

```bash
# Clone / navigate to the project root
cd link-intelligence-platform

# Copy environment (already done — .env exists)
# Edit secrets in .env before production!

# Start all services
docker compose up --build
```

Wait ~60–90 seconds for Kafka to fully initialize.

### 3. Access Points

| Service            | URL                             |
|--------------------|---------------------------------|
| API Gateway        | http://localhost:3000           |
| Swagger API Docs   | http://localhost:3000/api/docs  |
| Health Dashboard   | http://localhost:3000/health    |
| Kafdrop (Kafka UI) | http://localhost:9000           |

### 4. Run Dashboard (local dev)

```bash
cd dashboard
npm run dev
# → http://localhost:5173
```

---

## Smoke Test (curl)

```bash
# Register
curl -s -X POST http://localhost:3000/api/users/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"secret123"}' | jq .

# Login
TOKEN=$(curl -s -X POST http://localhost:3000/api/users/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"secret123"}' | jq -r '.accessToken')

# Create a link with campaign UTM tags
curl -s -X POST http://localhost:3000/api/links \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "originalUrl": "https://google.com",
    "customAlias": "google",
    "campaignSource": "newsletter",
    "campaignMedium": "email",
    "campaignName": "summer-launch"
  }' | jq .

# Test redirect (notice UTM params appended in Location header)
curl -I http://localhost:3000/google

# Check analytics
curl -s http://localhost:3000/api/analytics/links/1 \
  -H "Authorization: Bearer $TOKEN" | jq .
```

---

## Service Overview

### URL Service (`/services/url-service`)
- `POST /api/users/register` — Create account (returns API key)
- `POST /api/users/login` — JWT auth (15min access + 7d refresh)
- `POST /api/links` — Shorten URL (Base62 or custom alias)
- `GET /api/links` — Paginated link list
- `DELETE /api/links/:id` — Soft-delete (returns 410 Gone)

### Redirect Service (`/services/redirect-service`)
- `GET /:shortCode` — Resolve + redirect
  - LRU cache-aside via Redis (1hr sliding TTL)
  - Sliding-window rate limit: 100 req/min per IP
  - Fire-and-forget Kafka publish (never blocks redirect)
  - UTM params auto-appended if campaign tags set
  - 410 Gone for deleted or expired links

### Analytics Service (`/services/analytics-service`)
- Kafka consumer group: `link-analytics-group`
- Persists raw `ClickEvent` (MongoDB time-series collection)
- Upserts `LinkAnalytics` aggregations (daily buckets, top referrers)
- Socket.io: real-time push to `link:{linkId}` rooms
- `GET /api/analytics/dashboard` — User summary
- `GET /api/analytics/links/:id/timeseries` — Chart data

### API Gateway (`/services/api-gateway`)
- Global rate limit: 200 req/min per IP (Redis-backed)
- Dual auth: JWT Bearer OR `X-API-Key` header
- Swagger UI at `/api/docs`
- Aggregated `/health` endpoint

---

## Environment Variables

See `.env.example` for all available variables. Key secrets to change for production:

```env
JWT_ACCESS_SECRET=<cryptographically-random-32+-char-string>
JWT_REFRESH_SECRET=<cryptographically-random-32+-char-string>
POSTGRES_PASSWORD=<strong-password>
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Language | Node.js 20 (ES Modules + JSDoc) |
| API Framework | Express.js 5 |
| Primary DB | PostgreSQL 16 |
| Cache | Redis 7 (LRU allkeys-lru) |
| Analytics DB | MongoDB 7 (time-series collections) |
| Message Broker | Apache Kafka (KafkaJS) |
| Real-time | Socket.io 4 |
| Frontend | Vite + React 19, Recharts, React Query |
| Auth | JWT (access+refresh) + UUID API Keys |
| Encoding | Base62 (7 chars = 3.5T+ unique URLs) |
| Containers | Docker Compose |
| API Docs | Swagger UI (OpenAPI 3.0) |
