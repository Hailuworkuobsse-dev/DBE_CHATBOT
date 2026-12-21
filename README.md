# DBE_CHATBOT

A governed, retrieval-augmented conversational assistant foundation for the Development Bank of Ethiopia (DBE).

> **Status:** Phase A internal pilot foundation (v0.3). Not an officially approved DBE service. Do not connect to production customer or borrower records until security, legal, data-protection, and business owners approve.

## Product scope

- Public customer assistant for financing products, eligibility guidance, application steps, and general institutional information.
- Staff knowledge assistant for approved internal knowledge (separate authorization boundary).
- Continuous knowledge intelligence: capture unanswered questions, identify recurring gaps, and route candidate answers to authorized reviewers.
- Amharic and English first.

## Phase A (current)

Controlled **staff-only pilot** hardening:

| Control | Behavior |
|--------|----------|
| Registration | Public register off in production; use `POST /auth/provision` as ADMIN |
| Chat | `STAFF_ONLY_MODE` blocks anonymous `/chat`; use `/chat/staff` + JWT |
| Uploads | Review-before-index; no auto-approve in production |
| Retrieval | Approved + verified + **effective-date** window |
| AI | Production refuses `mock` unless `ALLOW_MOCK_IN_PROD=true` |
| Ops | Rate limits, security headers, structured logs, `/health` |
| Quality | Evaluation tests + GitHub Actions CI |
| Data | `npm run seed` creates pilot admin/reviewer + **non-official** sample chunks |

See [docs/PHASE_A_PILOT.md](docs/PHASE_A_PILOT.md).

## Architecture

- `apps/web` — React + Vite + Tailwind (chat + staff workspace)
- `apps/api` — NestJS, Prisma, hybrid RAG, ingestion, auth
- MySQL (source of truth), Qdrant (derived vectors), Redis (foundation)

## Quick start (local pilot)

```bash
cp .env.example .env
# set JWT_ACCESS_SECRET (≥32 chars); leave AI_PROVIDER=mock for local

docker compose -f infra/docker-compose.yml up -d

cd apps/api
npm install
npx prisma generate
npx prisma migrate dev
npm run seed
npm run start:dev

# other terminal
cd apps/web && npm install && npm run dev
```

1. Open the web app → **Staff knowledge**
2. Sign in with seeded admin (`admin@dbe.local` / password from `.env`)
3. Upload docs → **Verify & index** (reviewer/admin)
4. Return to chat (staff token) and ask questions

Optional vector reindex after Qdrant is up:

```bash
curl -X POST http://localhost:3000/api/v1/ingestion/reindex \
  -H "Authorization: Bearer <admin_token>"
```

### Tests / CI

```bash
cd apps/api && npm test
```

GitHub Actions runs API evaluation gates and web build on each push to `main`.

## Governance rules (non-negotiable)

1. Customer questions are not training truth.
2. Uploaded documents are untrusted until verified and approved.
3. Only approved, published, in-force knowledge may answer authoritatively.
4. Cite sources; abstain when evidence is missing or stale.
5. No credit decisions, eligibility guarantees, or borrower data exposure.
6. Authorization filters apply **before** retrieval.

## Roadmap

- **Phase A (done in repo):** staff-only pilot controls, health/logging/rate limits, effective dates, CI, seed.
- **Phase B:** SSO/OIDC, async ingestion + object storage, stronger ABAC, grounding validator, Amharic quality program.
- **Phase C:** public pilot after institutional sign-off.
