# FleetFlow — CLAUDE.md

AI-powered logistics route optimizer. 12-week build from setup to beta.

## Project structure

```
fleetflow/
├── apps/
│   ├── api/          # Node.js + Express + TypeScript backend
│   └── web/          # React + Vite + TypeScript frontend
├── services/
│   └── route-engine/ # Python + FastAPI AI route optimizer
├── packages/
│   ├── eslint-config/ # Shared ESLint + Prettier config
│   └── shared/       # Shared TypeScript types + OpenAPI spec
└── docker-compose.yml
```

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, Mapbox GL JS |
| Backend | Node.js, Express, TypeScript, BullMQ, Socket.IO |
| AI Engine | Python 3.11+, FastAPI, OR-Tools, OpenAI API |
| Database | MongoDB 7 (Atlas), Redis 7 |
| Auth | JWT (access + refresh), OAuth2 (Google) |
| Deployment | Docker, AWS ECS Fargate, GitHub Actions |

## Local dev setup

```bash
# Prerequisites: Node 20.19+, pnpm, Python 3.11+, Docker
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
cp services/route-engine/.env.example services/route-engine/.env
# Fill in API keys (Mapbox, OpenAI, traffic, weather providers)

docker compose up -d          # MongoDB + Redis
pnpm install                  # Install all JS/TS deps
cd services/route-engine && pip install -r requirements.txt

pnpm dev                      # Starts api (3001), web (5173), route-engine (8000)
```

## Key commands

```bash
# Development
pnpm dev                      # All services in parallel
pnpm --filter api dev         # API only
pnpm --filter web dev         # Frontend only
cd services/route-engine && uvicorn main:app --reload  # AI engine only

# Testing
pnpm test                     # All JS/TS unit tests
pnpm --filter api test        # API tests (Jest + Supertest)
pnpm --filter web test        # Frontend tests (Vitest)
cd services/route-engine && pytest  # Python tests

# Quality
pnpm lint                     # ESLint across all JS/TS
pnpm lint:fix                 # ESLint with autofix
pnpm format                   # Prettier write (format:check to verify only)
pnpm typecheck                # tsc --noEmit across all packages
cd services/route-engine && ruff check . && mypy .

# Build
pnpm build                    # Production builds
docker compose -f docker-compose.prod.yml build
```

## Environment variables (required)

```
# apps/api/.env
MONGODB_URI=
REDIS_URL=
JWT_SECRET=
JWT_REFRESH_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
ROUTE_ENGINE_URL=http://localhost:8000
SENDGRID_API_KEY=

# services/route-engine/.env
OPENAI_API_KEY=
MAPBOX_TOKEN=
TRAFFIC_API_KEY=         # TomTom or HERE
WEATHER_API_KEY=         # OpenWeatherMap or Tomorrow.io
REDIS_URL=

# apps/web/.env
VITE_API_URL=http://localhost:3001
VITE_MAPBOX_TOKEN=
```

## Architecture decisions

- **Route solver**: OR-Tools VRPTW solver, not a pure LLM — must hit <10s for 100 stops (PRD NFR).
- **LLM role**: parse free-text constraints → structured rules; write plain-language route summaries.
- **Fallback chain**: OR-Tools timeout → greedy nearest-neighbour → last known good route.
- **Async jobs**: route generation is async via BullMQ; `POST /routes/generate` returns a job id.
- **Real-time**: Socket.IO per company and per route; re-optimization runs every 5 min on active routes.
- **Multi-tenant**: every DB query filters by `companyId`; enforced in a middleware, not in controllers.
- **Driver positions**: browser Geolocation API (no vehicle telematics — out of scope).

## User roles (PRD section 3)

| Role | Key permissions |
|---|---|
| admin | Manage users and company settings; view/edit all routes |
| dispatcher | Create/edit routes, assign drivers, view analytics |
| driver | View assigned route, mark deliveries, share location |

## API conventions

- Base URL: `/api/v1`
- Auth header: `Authorization: Bearer <access_token>`
- Errors: `{ error: string, code: string, details?: object }`
- Route generation: `POST /routes/generate` → `{ jobId }` → poll `GET /routes/:id` for status
- OpenAPI spec: `packages/shared/openapi.yaml` — keep it in sync with implementation

## MongoDB collections

`companies`, `users`, `vehicles`, `drivers`, `routePlans`, `realTimeUpdates`, `driverPositions`, `notifications`, `auditLogs`

- Every collection has a `companyId` index.
- `deliveries` are embedded inside `routePlans`.
- `driverPositions` and `realTimeUpdates` have TTL indexes (30 days).
- `deliveries[].location` has a 2dsphere index for geo queries.

## Testing standards

- Unit test coverage target: **80%** on business logic (api and route-engine).
- Integration tests: Jest + Supertest for API endpoints, real test MongoDB.
- E2E: Playwright for main flows per role (login, generate route, mark delivery).
- Performance: k6 load test — 1,000 concurrent users; 100-stop route in <10s at p95.
- Run failing tests only while fixing; re-run full suite before merging.

## Git workflow

- Branch from `main`: `feat/`, `fix/`, `chore/` prefix.
- PRs require: CI green (lint + typecheck + tests), one review.
- Commit messages: conventional commits (`feat:`, `fix:`, `chore:` etc.).
- Never commit `.env` files or secrets.

## Deployment (staging and production)

- Merge to `main` → auto-deploy to staging (GitHub Actions).
- Tagged release (e.g. `v0.1.0`) → deploy to production after manual approval.
- Infrastructure: Terraform in `infra/`; separate `staging` and `production` workspaces.
- Monitor: CloudWatch / Grafana dashboards, Sentry for errors, uptime alerts.

## Out of scope (do not add without explicit approval)

- Vehicle telematics / hardware integration
- Native mobile apps (responsive web only)
- Languages other than English
- Multi-language support

## Open questions (settle in week 1)

- Mapbox vs Google Maps for production billing?
- Traffic provider: TomTom or HERE?
- OpenAI API vs self-hosted model for the generative layer?
- Beta customer list and expected daily stop volume?
