# FleetFlow — Phase-by-Phase Implementation Plan

> Detailed per-phase breakdown: goals, tasks, acceptance criteria, and skill requirements.
> Master plan: `PLAN.md` · Task tracker: `TASKS.md` · Architecture: `CLAUDE.md` · Skills: `SKILL.md`

---

## Phase 1 — Project scaffold and runtime skeleton

**Goal:** Every developer can clone the repo and run all services locally within 15 minutes.

**Depends on:** nothing  
**Unblocks:** every later phase  
**Merge order:** P1-1 first → P1-2 and P1-3 in parallel → P1-4 last

| Task | Branch | Deliverable |
|------|--------|-------------|
| P1-1 · Monorepo init | `feature/monorepo-scaffold` | `pnpm-workspace.yaml`, root `package.json`, `tsconfig.base.json`, `apps/api`, `apps/web`, `services/route-engine`, `packages/shared` skeletons |
| P1-2 · Docker Compose local | `feature/docker-compose-local` | `docker-compose.yml` with MongoDB 7 + Redis 7; `docker compose up -d` starts both |
| P1-3 · ESLint + Prettier | `feature/eslint-prettier-config` | Shared config package; `pnpm lint` and `pnpm format` work across all JS/TS |
| P1-4 · `.env.example` files | `feature/env-examples` | `apps/api/.env.example`, `apps/web/.env.example`, `services/route-engine/.env.example` with every required variable listed |

**Acceptance criteria:**
- `docker compose up -d` starts MongoDB and Redis with no errors.
- `pnpm install` completes from the monorepo root.
- `pnpm lint` runs ESLint on all packages and exits 0 on a clean tree.
- Each `.env.example` contains every variable listed in `CLAUDE.md`.

**Skills needed:** Node.js 20+, pnpm workspaces, Docker Compose, TypeScript tsconfig.

---

## Phase 2 — Shared types and API contract

**Goal:** Single source of truth for TypeScript types and the OpenAPI spec; prevents divergence between frontend, backend, and route engine.

**Depends on:** P1-1  
**Unblocks:** Phases 3, 4, 5, 7, 9  
**Merge order:** P2-1 → P2-2 → P2-3

| Task | Branch | Deliverable |
|------|--------|-------------|
| P2-1 · Core TS types | `feature/shared-types` | `packages/shared/src/types/` — `Company`, `User`, `Vehicle`, `Driver`, `RoutePlan`, `Delivery` interfaces; exported from package index |
| P2-2 · OpenAPI skeleton | `feature/openapi-spec` | `packages/shared/openapi.yaml` — base paths, auth scheme, error schema, placeholder paths for every endpoint group |
| P2-3 · Role + permission enums | `feature/role-enums` | `UserRole` enum (`admin` / `dispatcher` / `driver`); `Permission` enum; exported from `packages/shared` |

**Acceptance criteria:**
- `packages/shared` builds with `tsc --noEmit` and no errors.
- OpenAPI spec validates with `redocly lint` or equivalent.
- All three roles and their permission sets match `CLAUDE.md` section "User roles".

**Skills needed:** TypeScript generics, OpenAPI 3.1 spec authoring.

---

## Phase 3 — Database layer

**Goal:** All Mongoose schemas deployed; indexes enforce multi-tenancy, TTL expiry, and geo queries from day one.

**Depends on:** P1-2, P2-1  
**Unblocks:** Phases 4, 7, 8  
**Merge order:** P3-1 → P3-2 and P3-3 in parallel → P3-4

| Task | Branch | Deliverable |
|------|--------|-------------|
| P3-1 · Mongoose schemas | `feature/mongoose-schemas` | Schemas for all 9 collections: `companies`, `users`, `vehicles`, `drivers`, `routePlans`, `realTimeUpdates`, `driverPositions`, `notifications`, `auditLogs`; `companyId` index on every collection |
| P3-2 · TTL indexes | `feature/ttl-indexes` | 30-day TTL on `driverPositions` and `realTimeUpdates` |
| P3-3 · 2dsphere index | `feature/geo-indexes` | `deliveries[].location` 2dsphere index; `$geoNear` query helper tested |
| P3-4 · Seed script | `feature/db-seed-bootstrap` | `scripts/seed.ts` — one company, two dispatchers, three drivers, five vehicles, sample route with ten deliveries |

**Acceptance criteria:**
- All schemas match the type definitions in `packages/shared`.
- `db.driverPositions.getIndexes()` shows TTL index with `expireAfterSeconds: 2592000`.
- Geo query on `deliveries[].location` returns results sorted by distance.
- Seed script completes idempotently (re-run does not duplicate data).

**Skills needed:** Mongoose 7, MongoDB 7 indexes, 2dsphere, TTL, pymongo (for route-engine read access).

---

## Phase 4 — Auth and identity

**Goal:** Secure, role-aware authentication that is impossible to bypass; all subsequent endpoints rely on this middleware chain.

**Depends on:** P2-3, P3-1  
**Unblocks:** Phases 7, 9, protected routes  
**Merge order:** P4-1 and P4-3 in parallel → P4-2 after P4-1 → P4-4 last

| Task | Branch | Deliverable |
|------|--------|-------------|
| P4-1 · JWT token service | `feature/jwt-tokens` | Access token (15 min) + refresh token (7 days); `issueTokens`, `verifyAccess`, `rotateRefresh` functions; refresh stored in Redis |
| P4-2 · Google OAuth2 | `feature/google-oauth` | `GET /api/v1/auth/google` and callback; exchanges Google code for FleetFlow JWT pair |
| P4-3 · `require_role` middleware | `feature/rbac-middleware` | Express middleware factory `requireRole(...roles)`; 403 on role mismatch |
| P4-4 · `companyId` tenant middleware | `feature/tenant-middleware` | Runs before all controllers; attaches `req.companyId` from JWT; 401 if missing |

**Acceptance criteria:**
- Expired access token returns 401; valid refresh returns new token pair.
- Request with wrong role returns 403 with `{ error, code: "FORBIDDEN" }`.
- Every route in the router is wrapped with both middlewares; no controller reads `companyId` directly from token.
- Google OAuth2 flow completes end-to-end in a manual smoke test.

**Skills needed:** JWT (jsonwebtoken), Passport.js or custom OAuth2, Redis (ioredis), Express middleware.

---

## Phase 5 — Route engine core (Python / FastAPI)

**Goal:** A working VRPTW solver reachable over HTTP; the backbone of the entire optimization product.

**Depends on:** P1-4, P2-1  
**Unblocks:** Phase 6  
**Parallel with:** Phases 3 and 4  
**Merge order:** P5-1 → P5-2 → P5-3 and P5-4 in parallel

| Task | Branch | Deliverable |
|------|--------|-------------|
| P5-1 · FastAPI scaffold | `feature/route-engine-scaffold` | `services/route-engine/main.py`; Pydantic request/response schemas mirroring `packages/shared` types; `GET /health` → `{ status: "ok" }` |
| P5-2 · OR-Tools VRPTW solver | `feature/ortools-vrptw-solver` | `solver/vrptw.py`; accepts stops, vehicles, time windows, depot; returns ordered routes; solves 100 stops in <10 s |
| P5-3 · Fallback chain | `feature/solver-fallback-chain` | OR-Tools timeout (8 s hard limit) → greedy nearest-neighbour → last known good route from Redis |
| P5-4 · pytest harness | `feature/solver-unit-tests` | Fixture stop sets (10, 50, 100 stops); assert solve time and route validity; ≥ 80 % coverage on `solver/` |

**Acceptance criteria:**
- `GET /health` returns 200 within 100 ms.
- Solver returns a valid route for 100 stops in under 10 s on the CI runner.
- Fallback chain activates when solver is given an unsolvable problem; never raises an unhandled exception.
- pytest passes with ≥ 80 % coverage on solver module.

**Skills needed:** Python 3.11+, FastAPI, Pydantic v2, OR-Tools 9.x VRPTW, pytest, ruff, mypy.

---

## Phase 6 — LLM and AI layer

**Goal:** Natural-language constraints become structured solver inputs; completed routes get plain-English summaries drivers can read.

**Depends on:** P5-1  
**Parallel with:** Phases 3, 4, 7  
**Merge order:** P6-1 → P6-2 → P6-3

| Task | Branch | Deliverable |
|------|--------|-------------|
| P6-1 · OpenAI client setup | `feature/openai-client` | Shared async client with retry + exponential backoff; prompt template loader from `prompts/` directory |
| P6-2 · Constraint parser | `feature/constraint-parser` | `POST /parse-constraints` — accepts free-text string, returns structured `ConstraintSet` JSON (time windows, priority stops, vehicle restrictions) |
| P6-3 · Route summary generator | `feature/route-summary-generator` | `POST /summarize-route` — accepts solved `RoutePlan`, returns 2–3 sentence plain-English summary |

**Acceptance criteria:**
- Constraint parser extracts time windows and priority stops from at least five canonical test sentences.
- Summary generator output passes a manual readability check; no hallucinated stop names.
- Both endpoints degrade gracefully when `OPENAI_API_KEY` is absent (return empty/stub output, log warning).

**Skills needed:** OpenAI Python SDK, prompt engineering, Pydantic output parsing, async Python.

---

## Phase 7 — Backend API (Express)

**Goal:** Full REST API covering company data management and async route generation; the integration point for the frontend.

**Depends on:** P3-1, P4-4, P2-2  
**Unblocks:** Phases 8, 12  
**Merge order:** P7-1 → P7-2 and P7-3 in parallel → P7-4

| Task | Branch | Deliverable |
|------|--------|-------------|
| P7-1 · Express scaffold | `feature/api-scaffold` | `apps/api/src/app.ts`; global error handler returning `{ error, code, details? }`; `X-Request-ID` middleware; health endpoint `GET /api/v1/health` |
| P7-2 · CRUD endpoints | `feature/api-company-users` | `companies`, `users`, `vehicles`, `drivers` — full CRUD; protected by role middleware; OpenAPI spec updated |
| P7-3 · BullMQ queue + worker | `feature/bullmq-queue-worker` | Queue definition in Redis; `route-generation` worker process calls route-engine; job state transitions: `waiting → active → completed / failed` |
| P7-4 · Route generation async API | `feature/api-route-generation` | `POST /api/v1/routes/generate` → `{ jobId }`; `GET /api/v1/routes/:id` polls job status and returns route when complete |

**Acceptance criteria:**
- `POST /routes/generate` returns `{ jobId }` within 200 ms regardless of solver time.
- `GET /routes/:id` returns `{ status: "pending" | "processing" | "completed" | "failed", route? }`.
- All CRUD endpoints enforce `companyId` isolation (cross-tenant request returns 404, not 403).
- Error responses match the schema in `CLAUDE.md` on every 4xx/5xx path.

**Skills needed:** Express, BullMQ, Mongoose, Supertest, TypeScript strict mode.

---

## Phase 8 — Real-time and re-optimization

**Goal:** Dispatchers see driver positions and delivery status changes instantly; routes auto-improve as conditions change.

**Depends on:** P7-3, P7-4  
**Unblocks:** Phase 10, Phase 12  
**Merge order:** P8-1 → P8-2 and P8-3 in parallel → P8-4

| Task | Branch | Deliverable |
|------|--------|-------------|
| P8-1 · Socket.IO server | `feature/socketio-server` | Namespace per company (`/company/:id`) and per route (`/route/:id`); JWT auth on handshake |
| P8-2 · Driver position broadcast | `feature/driver-position-broadcast` | `POST /api/v1/driver/position` writes to `driverPositions` and emits `driver:position` event to company namespace |
| P8-3 · Delivery status events | `feature/delivery-status-events` | `PATCH /api/v1/deliveries/:id/status` updates `routePlans.deliveries[]` and emits `delivery:updated` to route namespace |
| P8-4 · Re-optimization scheduler | `feature/reoptimization-scheduler` | BullMQ repeatable job every 5 min; queries active routes; re-submits to solver if position or status changed since last run |

**Acceptance criteria:**
- Position update received by dispatcher browser within 500 ms of driver POST.
- Delivery status change triggers `delivery:updated` event in route namespace only (not cross-company).
- Re-optimization job fires every 300 s ± 10 s; skips routes with no changes.

**Skills needed:** Socket.IO 4.x, BullMQ repeatable jobs, Redis pub/sub.

---

## Phase 9 — Frontend core

**Goal:** A React app scaffold that handles auth, role-based layout, and type-safe API calls — the shell every feature screen plugs into.

**Depends on:** P2-1, P4-1, P7-1  
**Parallel with:** Phases 5, 6, 8  
**Merge order:** P9-1 → P9-2 and P9-3 in parallel → P9-4

| Task | Branch | Deliverable |
|------|--------|-------------|
| P9-1 · Vite + React scaffold | `feature/web-scaffold` | `apps/web` with React 18, TypeScript strict, Tailwind CSS, Vite; `pnpm --filter web dev` starts on port 5173 |
| P9-2 · Login + auth context | `feature/frontend-auth` | Login page (email/password + Google button); JWT stored in `httpOnly` cookie via API; `AuthContext` with `user`, `logout`, `refresh` |
| P9-3 · Role-aware layout | `feature/frontend-role-layout` | `<ProtectedRoute roles={[...]}>` guard; sidebar links filtered by role; redirect to login on 401 |
| P9-4 · Typed API client | `feature/frontend-api-client` | Generated from `packages/shared/openapi.yaml` using `openapi-typescript`; typed `fetch` wrappers in `src/api/` |

**Acceptance criteria:**
- Login with wrong credentials shows an inline error; correct credentials redirect to role-appropriate dashboard.
- Driver navigating to `/dispatcher` is redirected to their own dashboard.
- API client calls match the OpenAPI spec; TypeScript errors on spec drift.

**Skills needed:** React 18, Vite, Tailwind CSS, React Router, TypeScript, `openapi-typescript`.

---

## Phase 10 — Map and route visualization

**Goal:** Dispatchers and drivers see routes, stops, and live driver positions on an interactive map.

**Depends on:** P9-1, P8-1  
**Unblocks:** Phases 11, 12  
**Merge order:** P10-1 → P10-2 and P10-3 in parallel

| Task | Branch | Deliverable |
|------|--------|-------------|
| P10-1 · Mapbox base component | `feature/mapbox-base` | `<MapView>` component; initializes Mapbox GL JS with `VITE_MAPBOX_TOKEN`; reusable across dispatcher and driver views |
| P10-2 · Route path + stop overlay | `feature/map-route-overlay` | Renders route polyline and delivery-stop markers from `RoutePlan`; stops colour-coded by status (pending / completed / failed) |
| P10-3 · Live driver position layer | `feature/map-driver-positions` | Socket.IO `driver:position` events update marker position in real time; smooth interpolated movement |

**Acceptance criteria:**
- Map loads within 2 s on a broadband connection.
- Stop markers update colour within 1 s of `delivery:updated` event.
- Driver marker moves smoothly; no flicker on rapid position updates.

**Skills needed:** Mapbox GL JS 3.x, React bindings (`react-map-gl`), Socket.IO client.

---

## Phase 11 — Dispatcher dashboard

**Goal:** Dispatchers can create routes with natural-language constraints, assign resources, and monitor live progress from one screen.

**Depends on:** P9-3, P10-2, P7-4  
**Parallel with:** Phase 12  
**Merge order:** P11-1 → P11-2 and P11-3 in parallel → P11-4

| Task | Branch | Deliverable |
|------|--------|-------------|
| P11-1 · Route list page | `feature/dispatcher-route-list` | Table of all company routes; status badges; filter by date and status; click to open detail |
| P11-2 · Route creation form | `feature/dispatcher-route-create` | Multi-step form: add stops (address autocomplete) → free-text constraint textarea (sent to LLM parser) → submit → poll job status → open map view |
| P11-3 · Driver + vehicle assignment | `feature/dispatcher-assign` | Dropdown selects per route; validates vehicle capacity vs stop count; saves via `PATCH /routes/:id` |
| P11-4 · Analytics view | `feature/dispatcher-analytics` | Completion rate, average stops/route, on-time % — computed from `routePlans` aggregate; simple bar and line charts |

**Acceptance criteria:**
- Dispatcher can create a 10-stop route end-to-end without page reload.
- LLM-parsed constraints appear as editable chips before submission.
- Assignment validates capacity; over-capacity assignment shows an inline error.
- Analytics charts render within 1 s on the seed data set.

**Skills needed:** React 18, Tailwind CSS, Mapbox GL JS, Recharts or Chart.js (see `dataviz` skill), form handling (React Hook Form + Zod).

---

## Phase 12 — Driver interface

**Goal:** Drivers have a focused, mobile-friendly interface to follow their route and mark deliveries without confusion.

**Depends on:** P9-3, P10-2  
**Parallel with:** Phase 11  
**Merge order:** P12-1 → P12-2 and P12-3 in parallel

| Task | Branch | Deliverable |
|------|--------|-------------|
| P12-1 · Assigned route detail | `feature/driver-route-view` | Ordered stop list with ETA per stop; active stop highlighted; map shows current leg |
| P12-2 · Mark delivery complete | `feature/driver-mark-delivery` | "Complete" / "Failed" / "Attempted" buttons; optimistic UI update; `PATCH /deliveries/:id/status`; undo within 10 s |
| P12-3 · Browser Geolocation sharing | `feature/driver-geolocation` | On route-view load, start `watchPosition`; POST to `/driver/position` every 15 s; stop on page unload |

**Acceptance criteria:**
- Stop list updates order on delivery completion (completed moves to bottom).
- Optimistic UI reverts if the API call fails.
- Position updates POST every 15 ± 2 s while the page is in the foreground; stop within 5 s of unload.

**Skills needed:** Browser Geolocation API, React optimistic updates, Socket.IO client.

---

## Phase 13 — Testing and quality

**Goal:** Hit coverage targets and validate the full stack before shipping; no regressions reach production.

**Depends on:** Phases 7, 9, 11, 12  
**Merge order:** P13-1 and P13-2 in parallel → P13-3 and P13-4 in parallel → P13-5 last

| Task | Branch | Deliverable |
|------|--------|-------------|
| P13-1 · API integration tests | `feature/api-integration-tests` | Jest + Supertest; real test MongoDB (spawned via `@shelf/jest-mongodb` or Mongo Memory Server); ≥ 80 % coverage on `apps/api/src/` |
| P13-2 · Route-engine tests | `feature/route-engine-tests` | pytest with async support; fixture stop sets; ≥ 80 % coverage on `services/route-engine/` |
| P13-3 · Frontend unit tests | `feature/frontend-unit-tests` | Vitest + Testing Library; key components (`<MapView>`, `<ProtectedRoute>`, delivery mark flow) |
| P13-4 · Playwright E2E | `feature/e2e-playwright` | Three scripts: `login.spec.ts`, `generate-route.spec.ts`, `mark-delivery.spec.ts`; each runs for all three roles |
| P13-5 · k6 load test | `feature/k6-load-tests` | `tests/load/route-generation.js`; 1,000 VUs; assert p95 solve time < 10 s; assert error rate < 1 % |

**Acceptance criteria:**
- `pnpm test` exits 0 with coverage report showing ≥ 80 % on business logic.
- All Playwright specs pass against a local `docker compose up` stack.
- k6 test passes thresholds; results artifact committed alongside script.

**Skills needed:** Jest, Supertest, pytest, Vitest, Testing Library, Playwright, k6.

---

## Phase 14 — DevOps and delivery

**Goal:** Reproducible production images, automated CI/CD, cloud infrastructure, and observability — everything needed to ship and monitor the beta.

**Depends on:** Phase 13  
**Merge order:** P14-1 and P14-2 in parallel → P14-3 after P14-1 → P14-4 after P14-2 and P14-3 → P14-5 last

| Task | Branch | Deliverable |
|------|--------|-------------|
| P14-1 · Production Dockerfiles | `feature/docker-images-prod` | Multi-stage Dockerfiles for `apps/api`, `apps/web`, `services/route-engine`; images < 200 MB each |
| P14-2 · `docker-compose.prod.yml` | `feature/docker-compose-prod` | Full production stack with health checks, restart policies, and secrets via env file |
| P14-3 · GitHub Actions CI | `feature/github-actions-ci` | `.github/workflows/ci.yml` — lint → typecheck → tests → build; triggers on PR and merge to `main`; deploy-to-staging step on merge |
| P14-4 · Terraform ECS Fargate | `feature/terraform-ecs-fargate` | `infra/` with `staging` and `production` workspaces; ECS task definitions, ALB, ECR, IAM roles, VPC |
| P14-5 · Observability setup | `feature/observability-setup` | CloudWatch log groups + dashboard; Grafana dashboard JSON committed to repo; Sentry DSNs wired into all three services; uptime check with alerting |

**Acceptance criteria:**
- `docker compose -f docker-compose.prod.yml up` starts the full stack with no errors.
- CI pipeline completes in under 10 min on GitHub-hosted runners.
- `terraform plan` shows zero diff on a clean apply in staging.
- Sentry captures a test error from each service within 60 s of being thrown.
- Uptime alert fires within 2 min of taking the API health endpoint offline in staging.

**Skills needed:** Docker multi-stage builds, GitHub Actions, Terraform, AWS ECS Fargate, ECR, CloudWatch, Grafana, Sentry SDK.

---

## Cross-cutting checklist (every phase)

- [ ] All new endpoints added to `packages/shared/openapi.yaml` before or alongside the implementation.
- [ ] Every new DB query filters by `companyId`; enforced in middleware, not controller.
- [ ] No `.env` values or secrets in committed files.
- [ ] New feature branch from `main`; never stacked on another feature branch.
- [ ] PR includes at least one new test covering the happy path.
- [ ] `pnpm lint` and `pnpm typecheck` pass before opening the PR.
