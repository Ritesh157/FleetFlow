# FleetFlow — MEMORY.md

Living index of architectural decisions, open questions, constraints, and project context.
Update this file when decisions are made or context changes.

---

## Project snapshot

- **Goal**: AI-powered logistics route optimizer — 12-week build from setup to beta.
- **Timeline**: Week 1 currently; open questions below must be settled this week.
- **Stack locked**: OR-Tools (not pure LLM) for route solving; LLM only for NL parsing and summaries.

---

## Architectural decisions (locked)

| Decision | Rationale |
|---|---|
| OR-Tools VRPTW, not LLM for routing | Must solve 100 stops in <10s (PRD NFR) — LLMs can't meet this latency |
| Async route generation via BullMQ | Route jobs can be long; `POST /routes/generate` returns a job id immediately |
| `companyId` filter in middleware | Multi-tenancy enforced at one layer; controllers never handle tenant isolation |
| Socket.IO per-company and per-route | Real-time updates scoped to avoid cross-tenant data leaks |
| Re-optimization every 5 min on active routes | Balances freshness vs. compute cost |
| Browser Geolocation API for driver positions | No vehicle telematics hardware — out of scope |
| Fallback chain: OR-Tools → greedy → last known good | Prevents hard failure on timeout or solver error |
| `deliveries` embedded in `routePlans` | Avoids joins; delivery data is tightly coupled to its route plan |
| TTL indexes on `driverPositions` + `realTimeUpdates` (30 days) | Keeps collection size bounded without manual cleanup |

---

## Open questions (must settle — Week 1)

| # | Question | Options | Status |
|---|---|---|---|
| 1 | Map provider for production billing | Mapbox vs Google Maps | ⬜ Undecided |
| 2 | Traffic data provider | TomTom vs HERE | ⬜ Undecided |
| 3 | Generative layer | OpenAI API vs self-hosted model | ⬜ Undecided |
| 4 | Beta customers | List + expected daily stop volume | ⬜ Undecided |

---

## Hard constraints

- Route solver **must** complete 100 stops in **<10s** at p95 (PRD NFR).
- Every MongoDB query **must** filter by `companyId` — enforced by middleware.
- **Never** commit `.env` files or secrets.
- **Out of scope** (do not add without explicit approval):
  - Vehicle telematics / hardware integration
  - Native mobile apps (responsive web only)
  - Multi-language support

---

## Role permissions summary

| Role | Key permissions |
|---|---|
| `admin` | Manage users + company settings; view/edit all routes |
| `dispatcher` | Create/edit routes, assign drivers, view analytics |
| `driver` | View assigned route, mark deliveries, share location |

---

## Key file locations

| Artifact | Path |
|---|---|
| Shared TS types + OpenAPI spec | `packages/shared/openapi.yaml` |
| Docker local dev | `docker-compose.yml` |
| Docker production | `docker-compose.prod.yml` |
| Terraform infra | `infra/` (staging + production workspaces) |
| Route engine entry | `services/route-engine/main.py` |
| API entry | `apps/api/` |
| Frontend entry | `apps/web/` |

---

## CI / deployment flow

```
feat/* or fix/* branch
  → PR: CI (lint + typecheck + tests) + 1 review
  → merge to main → auto-deploy to staging
  → tag vX.Y.Z → deploy to production (manual approval)
```

---

## Monitoring stack

- **CloudWatch / Grafana** — runtime metrics and dashboards
- **Sentry** — error tracking across all services
- **k6** — load tests (1,000 concurrent users; 100-stop route <10s p95)
- **Uptime alerts** — configured in deployment pipeline
