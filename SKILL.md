# FleetFlow — SKILL.md

Skills, patterns, and competencies required to work on this codebase.

---

## Frontend (`apps/web`)

| Skill | Detail |
|---|---|
| React 18 | Functional components, hooks, context, Suspense |
| TypeScript | Strict mode, generics, shared types from `packages/shared` |
| Vite | Dev server config, env variables (`VITE_*` prefix) |
| Tailwind CSS | Utility-first styling, responsive design |
| Mapbox GL JS | Rendering routes, driver positions, delivery stops on map |
| Socket.IO client | Real-time route and position updates |
| Vitest | Unit testing components and hooks |
| Playwright | E2E tests for login, route generation, delivery marking |

---

## Backend (`apps/api`)

| Skill | Detail |
|---|---|
| Node.js 20+ | ESM modules, async/await patterns |
| Express + TypeScript | Typed route handlers, middleware chain |
| BullMQ | Async job queue for route generation; `POST /routes/generate` → job id |
| Socket.IO server | Per-company and per-route namespaces |
| JWT | Access + refresh token lifecycle; `Authorization: Bearer <token>` |
| OAuth2 (Google) | Google login integration |
| Jest + Supertest | Integration tests against real test MongoDB |
| Multi-tenancy | `companyId` filter enforced in middleware, never controllers |

---

## AI / Route Engine (`services/route-engine`)

| Skill | Detail |
|---|---|
| Python 3.11+ | Type hints, async patterns, `dataclasses` / Pydantic models |
| FastAPI | Async endpoints, dependency injection, Pydantic schemas |
| OR-Tools VRPTW | Vehicle Routing Problem with Time Windows solver; must solve 100 stops in <10s |
| OpenAI API | Parse free-text constraints → structured rules; generate plain-language summaries |
| Fallback chain | OR-Tools timeout → greedy nearest-neighbour → last known good route |
| pytest | Unit and async tests; 80% coverage target on business logic |
| ruff + mypy | Linting and strict type checking |

---

## Data layer

| Skill | Detail |
|---|---|
| MongoDB 7 (Atlas) | Document model, compound indexes, `$geoNear` for stop queries |
| Mongoose / pymongo | Schema design; `companyId` index on every collection |
| TTL indexes | `driverPositions` and `realTimeUpdates` expire after 30 days |
| 2dsphere index | `deliveries[].location` for geospatial queries |
| Redis 7 | BullMQ backing store; route-engine caching layer |

---

## DevOps / Infra

| Skill | Detail |
|---|---|
| Docker + Compose | Local dev (`docker-compose.yml`) and prod (`docker-compose.prod.yml`) |
| AWS ECS Fargate | Container deployment target |
| GitHub Actions | CI: lint → typecheck → tests → build → deploy to staging on merge to `main` |
| Terraform | `infra/` — separate `staging` and `production` workspaces |
| CloudWatch / Grafana | Runtime monitoring and dashboards |
| Sentry | Error tracking across all services |
| k6 | Load testing — 1,000 concurrent users; 100-stop route <10s at p95 |

---

## Cross-cutting conventions

- **API base**: `/api/v1`; errors: `{ error, code, details? }`
- **OpenAPI spec**: `packages/shared/openapi.yaml` — keep in sync with every endpoint change
- **Shared types**: `packages/shared` — single source of truth for TS types
- **Commits**: conventional commits (`feat:`, `fix:`, `chore:`)
- **Branches**: `feat/`, `fix/`, `chore/` from `main`
- **Coverage target**: 80% on business logic (api + route-engine)
- **Never**: commit `.env` files, add vehicle telematics, mobile apps, or multi-language support without explicit approval
