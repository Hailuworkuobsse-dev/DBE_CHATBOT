# DBE_CHATBOT

A governed, retrieval-augmented conversational assistant foundation for the Development Bank of Ethiopia (DBE).

> **Status:** Engineering starter / controlled pilot foundation. This is not an officially approved DBE service and must not be connected to production customer or borrower records until DBE security, legal, data-protection, and business owners approve it.

## Product scope

- Public customer assistant for financing products, eligibility guidance, application steps, and general institutional information.
- Staff knowledge assistant for approved internal knowledge (separate authorization boundary).
- Continuous knowledge intelligence: capture unanswered questions, identify recurring gaps, and route candidate answers to authorized reviewers.
- Amharic and English first; additional Ethiopian languages can be added after evaluation.

## Architecture

- `apps/web`: React + TypeScript + Vite + Tailwind customer chat interface.
- `apps/api`: NestJS API, Prisma persistence, RAG orchestration, feedback and knowledge-gap capture.
- MySQL: transactional system of record.
- Qdrant: semantic vector index; not the source of truth.
- Redis: queue/cache foundation.
- LLM/embedding provider: OpenAI-compatible API contract, configured through environment variables.
- `docs/DBE_CHATBOT_Architecture_and_Product_Design.pdf`: product and technical design.

## Quick start

1. Copy `.env.example` to `.env` and set provider credentials.
2. Run `docker compose -f infra/docker-compose.yml up -d`.
3. In `apps/api`, install dependencies, generate Prisma client, run migrations, then start the API.
4. In `apps/web`, install dependencies and start Vite.

This repository is a scaffold with a functioning chat orchestration path, citation-aware response contract, feedback endpoint, and question-gap capture. Document parsing, batch ingestion, language evaluation, enterprise SSO, and production hardening are subsequent implementation work.

## Non-negotiable governance rules

1. Customer questions are not training truth. They are feedback and knowledge-gap signals.
2. External websites and uploaded documents are untrusted until provenance, authority, effective date, and approval are verified.
3. Only approved, published, in-force knowledge may be used for authoritative customer answers.
4. Every substantive policy/product answer must cite the supporting source and page/section when available.
5. If evidence is absent, contradictory, stale, or access-restricted, the assistant must abstain or escalate.
6. Do not make or imply credit approval/rejection decisions, guarantee eligibility, change loan terms, or expose borrower information.
7. Public and staff retrieval indexes must be separated by access policy. Authorization filters must be enforced server-side before retrieval.

## Development caveat

The starter's `MockAIProvider` is deterministic and suitable only for local smoke tests. Replace it with a vetted provider adapter, add evaluation gates, and obtain DBE approval before pilot deployment.
