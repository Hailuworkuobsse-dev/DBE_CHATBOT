# Implementation status

## Included (v0.2)

- React chat interface with English/Amharic selector and responsive layout.
- Staff knowledge workspace (login, gaps, review queue, document upload).
- NestJS chat endpoint and request validation.
- Prisma data model for users, conversations, messages, sources, documents, chunks, citations, feedback, knowledge gaps, reviews, ingestion jobs, and audit events.
- JWT authentication with role-based access (`STAFF`, `REVIEWER`, `ADMIN`).
- Hybrid retrieval: MySQL lexical + Qdrant dense vectors with reciprocal rank fusion.
- Embedding provider abstraction (mock + OpenAI-compatible).
- PDF, DOCX, Excel/CSV text extraction, chunking, and optional auto-approve indexing.
- Knowledge review workflow: submit → review → approve/reject → publish (materializes retrieval chunks).
- Document verify-and-index path for uploaded files.
- Provider abstraction and deterministic mock provider.
- Persisted messages, citation records and abstention-driven knowledge-gap capture (with occurrence counting).
- Local MySQL, Redis and Qdrant Docker services.
- Amharic–English evaluation dataset and automated Jest quality tests.

## Not yet implemented / pilot hardening

- Production SSO / OIDC (current auth is local JWT).
- Full ABAC (department-level filters are modeled but not fully enforced on every query path).
- OCR for scanned PDFs, malware scanning, object storage (MinIO/S3).
- BullMQ workers for async ingestion at scale.
- Advanced Amharic normalization, transliteration, and mixed-language morphology.
- Cross-encoder reranking and citation-level answer validation.
- Analytics clustering, observability (traces/metrics), and formal red-team privacy tests.
- Official DBE systems integration and deployment hardening.

## Honest release position

This is an engineering foundation with a working hybrid RAG path, ingestion, and reviewer loop — not a completed enterprise banking chatbot. The mock providers are not suitable for real customer answers. No live DBE policy is embedded or represented as approved until reviewers publish verified content.
