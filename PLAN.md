# FleetFlow — Master Implementation Plan

> High-level strategy and delivery roadmap for the 12-week build.
> Phase details: `PLAN_PHASE.md` · Task tracker: `TASKS.md` · Architecture: `CLAUDE.md`

---

## Project objective

Build an AI-powered logistics route optimizer that lets dispatchers create optimized multi-stop delivery routes in under 10 seconds, gives drivers a mobile-friendly interface to execute those routes, and provides real-time visibility to all stakeholders. Ship a working beta in 12 weeks.

---

## Delivery timeline (weeks)

| Weeks | Focus | Phases |
|-------|-------|--------|
| 1 | Scaffold, tooling, shared contract | P1, P2 |
| 2–3 | Data layer, auth, route engine core | P3, P4, P5 |
| 4 | LLM layer + backend API skeleton | P6, P7 |
| 5–6 | Real-time, frontend core, maps | P8, P9, P10 |
| 7–8 | Dispatcher dashboard, driver interface | P11, P12 |
| 9–10 | Testing and quality gates | P13 |
| 11–12 | DevOps, staging deploy, beta cut | P14 |

---

## Architecture overview

```
┌─────────────────────────────────────────────────────────────┐
│  Browser (React 18 + Vite + Tailwind + Mapbox GL JS)        │
│  Socket.IO client  ·  Typed API client (from OpenAPI spec)  │
└───────────────────────────┬─────────────────────────────────┘
                            │ HTTPS / WebSocket
┌───────────────────────────▼─────────────────────────────────┐
│  Node.js / Express API  (port 3001)                         │
│  JWT auth  ·  companyId middleware  ·  BullMQ producer      │
│  Socket.IO server  ·  REST /api/v1                          │
└──────┬───────────────────────────────────────┬──────────────┘
       │ Mongoose                               │ BullMQ / Redis
┌──────▼──────┐                      ┌─────────▼──────────────┐
│  MongoDB 7  │                      │  Python FastAPI         │
│  (Atlas)    │                      │  route-engine (8000)    │
│  9 collections                     │  OR-Tools VRPTW         │
│  companyId  │                      │  OpenAI constraint parse│
│  TTL/geo    │                      │  Fallback chain         │
│  indexes    │                      └────────────────────────┘
└─────────────┘
```

---

## Non-functional requirements (hard limits)

| Metric | Target |
|--------|--------|
| Route solve time (100 stops) | < 10 s at p95 |
| Concurrent users (k6) | 1,000 |
| Test coverage (business logic) | ≥ 80 % |
| Re-optimization cadence | Every 5 min on active routes |
| Driver position TTL | 30 days |

---

## Key architectural decisions

| Decision | Choice | Reason |
|----------|--------|--------|
| Route solver | OR-Tools VRPTW | Deterministic, fast, proven for VRP; LLMs cannot hit <10 s NFR |
| LLM role | Constraint parsing + summaries only | Bounded scope prevents latency bleed into the solve path |
| Fallback chain | OR-Tools → greedy NN → last good route | Guarantees a result even under timeout or model failure |
| Job dispatch | BullMQ async (Redis-backed) | Decouples HTTP response from solver runtime |
| Multi-tenancy | `companyId` in middleware, not controllers | Single enforcement point, impossible to bypass per-route |
| Real-time | Socket.IO per-company + per-route rooms | Scoped broadcast; no cross-tenant leakage |
| Map provider | Mapbox GL JS (open question: billing) | Flexible vector tiles; swap token for Google Maps if billing decides it |
| Auth | JWT access + refresh + Google OAuth2 | Stateless scale; OAuth for enterprise onboarding |
| Driver position | Browser Geolocation API | No hardware integration required (out of scope) |

---

## Dependency graph (phase order)

```
P1 Scaffold
  └► P2 Shared types / OpenAPI
        ├► P3 Database layer
        ├► P4 Auth / identity
        └► P5 Route engine core
              └► P6 LLM layer
        P3 + P4 + P2 ──► P7 Backend API
                              └► P8 Real-time
        P2 + P4 + P7 ──► P9 Frontend core
                              └► P10 Maps
                                    ├► P11 Dispatcher dashboard
                                    └► P12 Driver interface
        P7 + P9 + P11 + P12 ──► P13 Testing
                                       └► P14 DevOps / delivery
```

Phases 3, 4, and 5 run in parallel after Phase 2 merges. Phase 9 is parallel to Phases 5, 6, and 8.

---

## Branch and merge strategy

- One feature branch per task: `feat/<slug>`, `fix/<slug>`, `chore/<slug>`.
- Branch always from `main`; never stack on another feature branch.
- Merge prerequisites listed per phase in `PLAN_PHASE.md` and `TASKS.md`.
- PR gates: ESLint + tsc --noEmit + full test suite green + one review.
- Conventional commits (`feat:`, `fix:`, `chore:`).
- Never commit `.env` files or secrets.

---

## Testing strategy

| Layer | Tool | Coverage target |
|-------|------|-----------------|
| API unit + integration | Jest + Supertest (real MongoDB) | 80 % business logic |
| Route engine | pytest | 80 % business logic |
| Frontend components | Vitest | Key components and hooks |
| E2E (per role) | Playwright | Login, generate route, mark delivery |
| Load | k6 | 1,000 concurrent; 100-stop route <10 s p95 |

---

## Deployment pipeline

```
git push feat/* ──► CI (lint → typecheck → tests → build)
merge to main   ──► Auto-deploy staging (GitHub Actions)
git tag v*.*.* ──► Manual approval ──► Production (ECS Fargate)
```

Infrastructure provisioned via Terraform (`infra/`) with separate `staging` and `production` workspaces.

---

## Open questions (resolve in week 1)

1. Mapbox vs Google Maps for production billing?
2. Traffic data provider: TomTom or HERE?
3. OpenAI API vs self-hosted model for the generative layer?
4. Beta customer list and expected daily stop volume?

---

## Out of scope

- Vehicle telematics / hardware integration
- Native mobile apps (responsive web only)
- Languages other than English / multi-language support
