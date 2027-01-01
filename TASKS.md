# FleetFlow — Task tracker

> Concise checklist for GitHub-visible progress.
> Architecture reference: `CLAUDE.md` · Skills reference: `SKILL.md` · Project memory: `MEMORY.md`

**Branch convention:** `feature/<repo-name>` (one feature branch per sub-task; open the PR against `main`)
**Status:** `Pending ❌` · `Completed ✅`

Sub-tasks in the same phase that do not share files can be open at the same time. Do not stack a branch on another feature branch. Merge the listed predecessor first when a row names one.

---

## Phase 1 — Project scaffold and runtime skeleton

> Depends on: nothing. Unblocks: every later phase.
> Merge order: P1-1 first. P1-2 and P1-3 in parallel after it. P1-4 last (env templates need all services to exist).

| Task | Branch | Status |
|------|--------|--------|
| P1-1 · Monorepo init — pnpm workspaces, root `package.json`, `tsconfig` base | `feature/monorepo-scaffold` | Completed ✅ |
| P1-2 · Docker Compose for local dev (MongoDB 7 + Redis 7) | `feature/docker-compose-local` | Completed ✅ |
| P1-3 · ESLint + Prettier config shared across all JS/TS packages | `feature/eslint-prettier-config` | Completed ✅ |
| P1-4 · `.env.example` files for `api`, `web`, and `route-engine` | `feature/env-examples` | Completed ✅ |

---

## Phase 2 — Shared types and API contract

> Depends on: P1-1. Unblocks: Phases 3, 4, 5, 7, and 9.
> Merge order: P2-1 first. P2-2 after it. P2-3 after P2-2.

| Task | Branch | Status |
|------|--------|--------|
| P2-1 · `packages/shared` — core TypeScript types (Company, User, Vehicle, Driver, RoutePlan, Delivery) | `feature/shared-types` | Completed ✅ |
| P2-2 · OpenAPI spec skeleton in `packages/shared/openapi.yaml` | `feature/openapi-spec` | Completed ✅ |
| P2-3 · Role and permission enums (`admin`, `dispatcher`, `driver`) | `feature/role-enums` | Completed ✅ |

---

## Phase 3 — Database layer

> Depends on: P1-2 and P2-1. Unblocks: Phases 4, 7, and 8.
> Merge order: P3-1 first. P3-2 and P3-3 in parallel after it. P3-4 last (needs all schemas for seed data).

| Task | Branch | Status |
|------|--------|--------|
| P3-1 · Mongoose schemas for all 9 collections with `companyId` indexes | `feature/mongoose-schemas` | Completed ✅ |
| P3-2 · TTL indexes on `driverPositions` and `realTimeUpdates` (30-day expiry) | `feature/ttl-indexes` | Completed ✅ |
| P3-3 · 2dsphere index on `deliveries[].location` for geo queries | `feature/geo-indexes` | Completed ✅ |
| P3-4 · Database seed script and demo bootstrap data | `feature/db-seed-bootstrap` | Completed ✅ |

---

## Phase 4 — Auth and identity

> Depends on: P2-3 and P3-1. Unblocks: Phases 7, 9, and protected routes.
> Merge order: P4-1 and P4-3 in parallel. P4-2 after P4-1. P4-4 last (middleware order depends on all auth pieces).

| Task | Branch | Status |
|------|--------|--------|
| P4-1 · JWT access + refresh token service | `feature/jwt-tokens` | Completed ✅ |
| P4-2 · Google OAuth2 integration | `feature/google-oauth` | Completed ✅ |
| P4-3 · `require_role` middleware for `admin`, `dispatcher`, `driver` | `feature/rbac-middleware` | Completed ✅ |
| P4-4 · `companyId` tenant-isolation middleware (enforced before all controllers) | `feature/tenant-middleware` | Completed ✅ |

---

## Phase 5 — Route engine core (Python / FastAPI)

> Depends on: P1-4 and P2-1. Unblocks: Phase 6. Parallel with Phases 3 and 4.
> Merge order: P5-1 first. P5-2 after it. P5-3 and P5-4 in parallel after P5-2.

| Task | Branch | Status |
|------|--------|--------|
| P5-1 · FastAPI app skeleton, Pydantic schemas, health endpoint | `feature/route-engine-scaffold` | Completed ✅ |
| P5-2 · OR-Tools VRPTW solver integration (<10s for 100 stops) | `feature/ortools-vrptw-solver` | Completed ✅ |
| P5-3 · Fallback chain: greedy nearest-neighbour → last known good route | `feature/solver-fallback-chain` | Completed ✅ |
| P5-4 · pytest harness for solver — unit tests with fixture stop sets | `feature/solver-unit-tests` | Completed ✅ |

---

## Phase 6 — LLM and AI layer

> Depends on: P5-1. Parallel with Phases 3, 4, and 7.
> Merge order: P6-1 first. P6-2 after it. P6-3 after P6-2.

| Task | Branch | Status |
|------|--------|--------|
| P6-1 · OpenAI client setup and prompt templates | `feature/openai-client` | Completed ✅ |
| P6-2 · Free-text constraint parser (NL → structured rules via LLM) | `feature/constraint-parser` | Completed ✅ |
| P6-3 · Plain-language route summary generator | `feature/route-summary-generator` | Completed ✅ |

---

## Phase 7 — Backend API (Express)

> Depends on: P3-1, P4-4, and P2-2. Unblocks: Phases 8 and 12.
> Merge order: P7-1 first. P7-2 and P7-3 in parallel after it. P7-4 last (route generation needs vehicles + drivers).

| Task | Branch | Status |
|------|--------|--------|
| P7-1 · Express app skeleton, error handler, request-id middleware | `feature/api-scaffold` | Completed ✅ |
| P7-2 · Company, user, vehicle, and driver CRUD endpoints | `feature/api-company-users` | Completed ✅ |
| P7-3 · BullMQ job queue setup and worker process | `feature/bullmq-queue-worker` | Pending ❌ |
| P7-4 · Route generation async API (`POST /routes/generate` → job id; `GET /routes/:id` poll) | `feature/api-route-generation` | Pending ❌ |

---

## Phase 8 — Real-time and re-optimization

> Depends on: P7-3 and P7-4. Unblocks: Phase 10 and Phase 12.
> Merge order: P8-1 first. P8-2 and P8-3 in parallel after it. P8-4 last (scheduler needs Socket.IO and the solver).

| Task | Branch | Status |
|------|--------|--------|
| P8-1 · Socket.IO server setup with per-company and per-route namespaces | `feature/socketio-server` | Pending ❌ |
| P8-2 · Driver position ingestion and broadcast | `feature/driver-position-broadcast` | Pending ❌ |
| P8-3 · Real-time delivery status update events | `feature/delivery-status-events` | Pending ❌ |
| P8-4 · 5-minute re-optimization scheduler for active routes | `feature/reoptimization-scheduler` | Pending ❌ |

---

## Phase 9 — Frontend core

> Depends on: P2-1, P4-1, and P7-1. Parallel with Phases 5, 6, and 8.
> Merge order: P9-1 first. P9-2 and P9-3 in parallel after it. P9-4 last (typed client needs the full OpenAPI spec).

| Task | Branch | Status |
|------|--------|--------|
| P9-1 · Vite + React 18 + TypeScript + Tailwind CSS app scaffold | `feature/web-scaffold` | Pending ❌ |
| P9-2 · Login page, JWT token storage, and auth context | `feature/frontend-auth` | Pending ❌ |
| P9-3 · Role-aware layout and protected route guards | `feature/frontend-role-layout` | Pending ❌ |
| P9-4 · Typed API client generated from OpenAPI spec | `feature/frontend-api-client` | Pending ❌ |

---

## Phase 10 — Map and route visualization

> Depends on: P9-1 and P8-1. Unblocks: Phases 11 and 12.
> Merge order: P10-1 first. P10-2 and P10-3 in parallel after it.

| Task | Branch | Status |
|------|--------|--------|
| P10-1 · Mapbox GL JS integration and base map component | `feature/mapbox-base` | Pending ❌ |
| P10-2 · Route path and delivery-stop overlay on map | `feature/map-route-overlay` | Pending ❌ |
| P10-3 · Live driver position layer with Socket.IO | `feature/map-driver-positions` | Pending ❌ |

---

## Phase 11 — Dispatcher dashboard

> Depends on: P9-3, P10-2, and P7-4. Parallel with Phase 12.
> Merge order: P11-1 first. P11-2 and P11-3 in parallel after it. P11-4 last.

| Task | Branch | Status |
|------|--------|--------|
| P11-1 · Route list and status overview page | `feature/dispatcher-route-list` | Pending ❌ |
| P11-2 · Route creation form with free-text constraint input | `feature/dispatcher-route-create` | Pending ❌ |
| P11-3 · Driver and vehicle assignment UI | `feature/dispatcher-assign` | Pending ❌ |
| P11-4 · Analytics and delivery summary view | `feature/dispatcher-analytics` | Pending ❌ |

---

## Phase 12 — Driver interface

> Depends on: P9-3 and P10-2. Parallel with Phase 11.
> Merge order: P12-1 first. P12-2 and P12-3 in parallel after it.

| Task | Branch | Status |
|------|--------|--------|
| P12-1 · Assigned route detail page with stop list | `feature/driver-route-view` | Pending ❌ |
| P12-2 · Mark delivery complete action with optimistic UI | `feature/driver-mark-delivery` | Pending ❌ |
| P12-3 · Browser Geolocation API — position sharing to backend | `feature/driver-geolocation` | Pending ❌ |

---

## Phase 13 — Testing and quality

> Depends on: Phases 7, 9, 11, and 12.
> Merge order: P13-1 and P13-2 in parallel. P13-3 and P13-4 in parallel. P13-5 last (needs full app stack).

| Task | Branch | Status |
|------|--------|--------|
| P13-1 · Jest + Supertest API integration tests against real test MongoDB (80% coverage target) | `feature/api-integration-tests` | Pending ❌ |
| P13-2 · pytest route-engine unit tests (80% coverage target) | `feature/route-engine-tests` | Pending ❌ |
| P13-3 · Vitest frontend unit tests for components and hooks | `feature/frontend-unit-tests` | Pending ❌ |
| P13-4 · Playwright E2E tests — login, generate route, mark delivery (per role) | `feature/e2e-playwright` | Pending ❌ |
| P13-5 · k6 load test — 1,000 concurrent users; 100-stop route <10s at p95 | `feature/k6-load-tests` | Pending ❌ |

---

## Phase 14 — DevOps and delivery

> Depends on: Phase 13. Image and Terraform files do not import the graph.
> Merge order: P14-1 and P14-2 in parallel. P14-3 after P14-1. P14-4 after P14-2 and P14-3. P14-5 last.

| Task | Branch | Status |
|------|--------|--------|
| P14-1 · Production Dockerfiles for `api`, `web`, and `route-engine` | `feature/docker-images-prod` | Pending ❌ |
| P14-2 · `docker-compose.prod.yml` production stack | `feature/docker-compose-prod` | Pending ❌ |
| P14-3 · GitHub Actions CI pipeline (lint → typecheck → tests → build) | `feature/github-actions-ci` | Pending ❌ |
| P14-4 · Terraform for AWS ECS Fargate — `staging` and `production` workspaces | `feature/terraform-ecs-fargate` | Pending ❌ |
| P14-5 · CloudWatch / Grafana dashboards, Sentry setup, uptime alerts | `feature/observability-setup` | Pending ❌ |

---

## Dependency overview

```text
P1 Scaffold
  ├─► P2 Shared types
  │     ├─► P3 Database ──────────────────────────────────────────┐
  │     ├─► P4 Auth ──────────────────────────────────────────────┤
  │     └─► P5 Route engine core ─► P6 LLM layer ────────────────┤
  │                                                               │
  │          P3 + P4 + P2 ──► P7 Backend API ──────────────────► ┤
  │                                 └─► P8 Real-time             │
  │                                                               │
  │          P2 + P4 + P7 ──► P9 Frontend core ──► P10 Maps ─► ──┤
  │                                                   ├─► P11 Dispatcher │
  │                                                   └─► P12 Driver     │
  │                                                                       │
  └──────────────────────────────────────────────────────────────────────►
       P7 + P9 + P11 + P12 ──► P13 Testing ──► P14 DevOps and delivery
```

Phases 3, 4, and 5 start together once Phase 2 merges. Phase 7 waits only on Phase 3, 4, and 2. Phase 9 is parallel to Phases 5, 6, and 8. Phase 13 is the integration gate before delivery.

---

## Map to `CLAUDE.md` architecture

| This file | Architecture component in `CLAUDE.md` |
|-----------|---------------------------------------|
| Phase 1 | Monorepo, Docker, ESLint |
| Phase 2 | `packages/shared`, OpenAPI spec |
| Phase 3 | MongoDB collections, indexes |
| Phase 4 | JWT, OAuth2, `companyId` middleware |
| Phase 5 | OR-Tools VRPTW, fallback chain |
| Phase 6 | OpenAI API — constraint parser + summaries |
| Phase 7 | Express API, BullMQ, `/api/v1` conventions |
| Phase 8 | Socket.IO, re-optimization scheduler |
| Phase 9 | React 18 + Vite + Tailwind scaffold |
| Phase 10 | Mapbox GL JS, route and position overlays |
| Phase 11 | Dispatcher role flows |
| Phase 12 | Driver role flows, Geolocation API |
| Phase 13 | Jest, Supertest, Vitest, Playwright, k6 |
| Phase 14 | Docker, ECS Fargate, GitHub Actions, Terraform, Sentry |

---

## Progress summary

| Phase | Name | Tasks | Completed |
|-------|------|-------|-----------|
| 1 | Project scaffold and runtime skeleton | 4 | 4 |
| 2 | Shared types and API contract | 3 | 3 |
| 3 | Database layer | 4 | 4 |
| 4 | Auth and identity | 4 | 0 |
| 5 | Route engine core | 4 | 0 |
| 6 | LLM and AI layer | 3 | 0 |
| 7 | Backend API | 4 | 0 |
| 8 | Real-time and re-optimization | 4 | 0 |
| 9 | Frontend core | 4 | 0 |
| 10 | Map and route visualization | 3 | 0 |
| 11 | Dispatcher dashboard | 4 | 0 |
| 12 | Driver interface | 3 | 0 |
| 13 | Testing and quality | 5 | 0 |
| 14 | DevOps and delivery | 5 | 0 |
| **Total** | | **54** | **11** |
