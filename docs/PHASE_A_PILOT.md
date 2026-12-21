# Phase A — Controlled internal pilot

This document describes the Phase A hardening applied to DBE_CHATBOT for a **staff-only internal pilot**.

## Goals

- Authenticated staff access only (no anonymous public chat in pilot defaults)
- Review-before-index for uploaded documents
- Effective-date aware retrieval
- Production configuration fail-fast guards
- Rate limiting, security headers, structured request logs
- Health endpoints for orchestration
- Seed data that is clearly non-official sample content
- CI quality gates (unit + evaluation tests)

## Configuration switches

| Variable | Pilot recommendation |
|----------|----------------------|
| `NODE_ENV=production` | Required for full guards |
| `JWT_ACCESS_SECRET` | ≥32 char random secret |
| `ALLOW_PUBLIC_REGISTER` | `false` in prod |
| `STAFF_ONLY_MODE` | `true` in prod (default when `NODE_ENV=production`) |
| `ALLOW_AUTO_APPROVE_UPLOADS` | `false` |
| `AI_PROVIDER` | `openai-compatible` with approved endpoint, or emergency `ALLOW_MOCK_IN_PROD=true` |
| `VITE_STAFF_ONLY_MODE` | `true` |

## Bootstrap sequence

1. Start infrastructure: `docker compose -f infra/docker-compose.yml up -d`
2. Configure `.env` from `.env.example`
3. `cd apps/api && npm install && npx prisma generate && npx prisma migrate dev`
4. `npm run seed` — creates ADMIN + REVIEWER and sample approved EN/AM chunks
5. `npm run start:dev`
6. Web: `cd apps/web && npm install && npm run dev`
7. Sign in as seeded admin/reviewer under **Staff knowledge**
8. Optional: `POST /api/v1/ingestion/reindex` as ADMIN after Qdrant is healthy
9. Chat via staff session (Bearer token)

## API notes

- `GET /api/v1/health` — liveness/dependency snapshot
- `GET /api/v1/health/ready` — readiness shape
- `POST /api/v1/auth/register` — blocked when public register disabled
- `POST /api/v1/auth/provision` — ADMIN-only user creation
- `POST /api/v1/chat` — forbidden when `STAFF_ONLY_MODE=true`
- `POST /api/v1/chat/staff` — authenticated staff chat
- Uploads never auto-approve in production

## Explicit non-goals for Phase A

- Full institutional SSO/OIDC (provisioning API is the interim control)
- Async worker queue / object storage
- OCR and malware scanning appliances
- Official DBE policy corpus (seed content is synthetic pilot text only)

## Exit criteria toward Phase B

- SSO integration decision completed
- Pen-test findings triaged
- Expanded human-labeled Amharic evaluation set
- Async ingestion under load test
- Business owner sign-off on knowledge domains
