# Implementation status

## Included
- React chat interface with English/Amharic selector and responsive layout.
- NestJS chat endpoint and request validation.
- Prisma data model for conversations, messages, sources, documents, chunks, citations, feedback, knowledge gaps, reviews and audit events.
- Approved/public/verified MySQL retrieval baseline.
- Provider abstraction and deterministic mock provider.
- Persisted messages, citation records and abstention-driven knowledge-gap capture.
- Local MySQL, Redis and Qdrant Docker services.

## Not yet implemented
- Qdrant vector indexing, hybrid retrieval and reranking.
- Production authentication, staff roles and department-level ABAC.
- PDF/DOCX/Excel ingestion, OCR, duplicate/conflict checks.
- Human approval/publishing UI and reviewer authorization.
- Analytics, clustering, evaluation and observability.
- Official DBE systems integration, SSO and deployment hardening.

## Honest release position
This is an engineering foundation, not a completed enterprise banking chatbot. The mock provider is not suitable for real customer answers. Retrieval is lexical; Amharic support is currently script detection only. No live DBE policy is embedded or represented as approved.
