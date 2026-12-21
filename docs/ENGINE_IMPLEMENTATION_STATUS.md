# Implementation status

## Included (v0.3 / Phase A pilot)

- React chat interface with English/Amharic selector and responsive layout.
- Staff knowledge workspace (login, gaps, review queue, document upload).
- **Staff-only pilot mode** (default in production): public `/chat` disabled; web uses `/chat/staff` with Bearer token.
- NestJS chat endpoint and request validation.
- Prisma data model for users, conversations, messages, sources, documents, chunks, citations, feedback, knowledge gaps, reviews, ingestion jobs, and audit events.
- JWT authentication with role-based access (`STAFF`, `REVIEWER`, `ADMIN`).
- Public registration can be disabled; **ADMIN provision** endpoint for controlled user creation.
- Hybrid retrieval: MySQL lexical + Qdrant dense vectors with reciprocal rank fusion.
- **Effective-date filters** on knowledge sources during retrieval.
- **Review-before-index**: production blocks upload auto-approve.
- Embedding provider abstraction (mock + OpenAI-compatible) with **production refuse-mock** guard.
- PDF, DOCX, Excel/CSV text extraction, chunking, hardened MIME/extension checks.
- Knowledge review workflow: submit → review → approve/reject → publish.
- Document verify-and-index path for uploaded files.
- Rate limiting (`@nestjs/throttler`), security headers, structured HTTP logs with request IDs.
- Health/readiness endpoints.
- Pilot seed script (admin/reviewer + sample approved EN/AM chunks).
- Evaluation dataset, Phase A safety gate tests, GitHub Actions CI.
- Local MySQL, Redis and Qdrant Docker services.

## Not yet implemented / Phase B+

- Production SSO / OIDC (current auth is local JWT + admin provision).
- Full department-level ABAC on every query path.
- OCR for scanned PDFs, malware scanning, object storage (MinIO/S3).
- BullMQ workers for async ingestion at scale.
- Advanced Amharic normalization and morphology.
- Cross-encoder reranking and strict citation-level answer validation.
- Full observability (Prometheus/OTel), formal red-team privacy tests.
- Official DBE systems integration and deployment hardening.

## Honest release position

Phase A is a **controlled internal pilot foundation**. Seed knowledge is synthetic and non-official. Do not expose to the public internet or connect to borrower systems until institutional security, legal, and business owners approve.
