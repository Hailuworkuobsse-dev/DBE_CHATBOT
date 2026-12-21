# DBE_CHATBOT

A governed, retrieval-augmented conversational assistant foundation for the Development Bank of Ethiopia (DBE).

> **Status:** Engineering pilot foundation (v0.2). This is not an officially approved DBE service and must not be connected to production customer or borrower records until DBE security, legal, data-protection, and business owners approve it.

## Product scope

- Public customer assistant for financing products, eligibility guidance, application steps, and general institutional information.
- Staff knowledge assistant for approved internal knowledge (separate authorization boundary).
- Continuous knowledge intelligence: capture unanswered questions, identify recurring gaps, and route candidate answers to authorized reviewers.
- Amharic and English first; additional Ethiopian languages can be added after evaluation.

## Architecture

- `apps/web`: React + TypeScript + Vite + Tailwind customer chat interface and staff knowledge workspace.
- `apps/api`: NestJS API, Prisma persistence, hybrid RAG orchestration, ingestion, auth, feedback and knowledge-gap capture.
- MySQL: transactional system of record.
- Qdrant: semantic vector index; not the source of truth.
- Redis: queue/cache foundation.
- LLM/embedding provider: OpenAI-compatible API contract, configured through environment variables.
- `docs/DBE_CHATBOT_Architecture_and_Product_Design.pdf`: product and technical design.

## What v0.2 implements

1. **Qdrant embeddings + hybrid retrieval** — dense vectors in Qdrant fused with MySQL lexical search (reciprocal rank fusion). Mock embeddings for offline/CI; OpenAI-compatible embeddings when configured.
2. **PDF / DOCX / Excel ingestion** — upload pipeline extracts text, chunks, stores provenance, and indexes approved chunks.
3. **Secure authentication + staff permissions** — JWT auth with roles `STAFF`, `REVIEWER`, `ADMIN` and role guards on knowledge/ingestion endpoints.
4. **Knowledge review & approval dashboard** — staff UI and APIs for gaps, candidate Q&A review, publish, and document verification.
5. **Amharic–English evaluation dataset + automated tests** — `apps/api/evaluation/` with language detection, intent, abstention, and fusion contract tests (`npm run test:eval` in the API workspace).

## Quick start

1. Copy `.env.example` to `.env` and set provider credentials / `JWT_ACCESS_SECRET`.
2. Run `docker compose -f infra/docker-compose.yml up -d` (MySQL, Redis, Qdrant).
3. In `apps/api`:
   - `npm install`
   - `npx prisma generate`
   - `npx prisma migrate dev` (or deploy)
   - `npm run start:dev`
4. In `apps/web`:
   - `npm install`
   - `npm run dev`
5. Register a staff user: `POST /api/v1/auth/register` with email, password, displayName, optional role.
6. Open the web app → **Staff knowledge** to upload documents, review gaps, and publish answers.

### Evaluation

```bash
cd apps/api
npm test
# or
npm run test:eval
```

## Non-negotiable governance rules

1. Customer questions are not training truth. They are feedback and knowledge-gap signals.
2. External websites and uploaded documents are untrusted until provenance, authority, effective date, and approval are verified.
3. Only approved, published, in-force knowledge may be used for authoritative customer answers.
4. Every substantive policy/product answer must cite the supporting source and page/section when available.
5. If evidence is absent, contradictory, stale, or access-restricted, the assistant must abstain or escalate.
6. Do not make or imply credit approval/rejection decisions, guarantee eligibility, change loan terms, or expose borrower information.
7. Public and staff retrieval indexes must be separated by access policy. Authorization filters must be enforced server-side before retrieval.

## Development caveat

The starter's `MockAIProvider` / `MockEmbeddingProvider` are deterministic and suitable for local smoke tests and CI. Replace them with a vetted provider adapter, expand evaluation gates, and obtain DBE approval before pilot deployment.
