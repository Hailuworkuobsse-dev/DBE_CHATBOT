# DBE_CHATBOT

A governed, retrieval-augmented conversational assistant foundation for the Development Bank of Ethiopia (DBE).

> **Status:** Phase B hardened internal pilot (v0.4). Not an officially approved DBE service.

## Phases

| Phase | Focus |
|-------|--------|
| **A** | Staff-only pilot, config guards, rate limits, effective dates, CI, seed |
| **B** | Async ingestion + MinIO, OIDC scaffold, ABAC, grounding validator, Amharic quality, DR docs |
| **C** | Public pilot after institutional sign-off |

## Architecture

- `apps/web` — React chat + staff knowledge workspace
- `apps/api` — NestJS API, hybrid RAG, grounding gate, auth (JWT + OIDC), async ingestion
- MySQL (truth), Qdrant (vectors), Redis (BullMQ), MinIO (files)

## Quick start

```bash
cp .env.example .env
docker compose -f infra/docker-compose.yml up -d

cd apps/api
npm install
npx prisma generate && npx prisma migrate dev
npm run seed
npm run start:dev

cd apps/web && npm install && npm run dev
```

Staff knowledge → sign in (`admin@dbe.local`) → upload documents (queued when Redis/MinIO up) → verify & index → chat via staff session.

### Useful endpoints

- `GET /api/v1/health`
- `POST /api/v1/ingestion/upload` → may return `QUEUED`
- `GET /api/v1/ingestion/jobs/:id`
- `GET /api/v1/auth/oidc/status`
- `GET /api/v1/auth/oidc/login`

### Docs

- [Phase A pilot](docs/PHASE_A_PILOT.md)
- [Phase B hardening](docs/PHASE_B_HARDENING.md)
- [Backup & DR](docs/BACKUP_AND_DR.md)
- [Security checklist](docs/SECURITY_CHECKLIST.md)

### Tests

```bash
cd apps/api && npm test
```

## Governance

1. Customer questions are not training truth.
2. Uploads are untrusted until verified.
3. Only approved, in-force knowledge may answer authoritatively.
4. Grounding gate must abstain when evidence is weak.
5. No credit decisions or borrower data exposure.
6. Authorization filters apply **before** retrieval.
