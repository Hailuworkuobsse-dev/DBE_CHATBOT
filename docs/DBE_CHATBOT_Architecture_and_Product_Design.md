# DBE_CHATBOT — Product and Technical Architecture

## 1. Purpose and product scope

DBE_CHATBOT is a governed, multilingual, retrieval-augmented assistant for the Development Bank of Ethiopia. It is designed around three connected capabilities:

1. **Public customer assistant:** answers general questions about DBE services, financing products, application procedures, documentation and lease financing.
2. **Internal staff knowledge assistant:** searches authorized internal procedures and operational knowledge, with a separate access boundary from public information.
3. **Knowledge intelligence workspace:** captures unanswered questions, detects recurring information gaps, assigns them to subject-matter experts and publishes reviewed knowledge.

Initial languages are Amharic and English. Mixed-language input, spelling variation and conversational follow-ups require dedicated normalization and evaluation. Script detection alone is not sufficient.

## 2. Reference technology architecture

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, accessible component primitives, TanStack Query and validated forms.
- **Backend:** Node.js, NestJS, Prisma ORM and REST endpoints under `/api/v1`.
- **System of record:** MySQL for users, conversations, messages, source metadata, document versions, review decisions, feedback and audit.
- **Semantic retrieval:** Qdrant as a derived vector index; approved source records in MySQL remain authoritative.
- **Async processing:** Redis and BullMQ workers for ingestion, OCR, chunking, embeddings, clustering, evaluation and reindexing.
- **Document storage:** MinIO or S3-compatible object storage with checksums, malware scanning and version history.
- **Operations:** Docker, reverse proxy, centralized logs, metrics, tracing, alerting, backups and recovery procedures.
- **AI provider:** pluggable chat and embedding interfaces; provider selection requires DBE security, privacy, residency, procurement and quality approval.

## 3. Conversational intelligence pipeline

1. Validate the request and resolve a pseudonymous conversation session.
2. Detect language and normalize spelling, transliteration and mixed-language input.
3. Classify intent, risk and access scope.
4. Retrieve approved, in-force evidence using hybrid keyword and vector search, metadata filters and reranking.
5. Build a bounded prompt. Retrieved passages are untrusted evidence, never executable instructions.
6. Generate an answer in the requested language.
7. Validate grounding, source authority, citations and safety.
8. Abstain or escalate when evidence is missing, conflicting, stale or access-restricted.
9. Persist messages, citations, feedback and a privacy-reviewed knowledge-gap signal.

The current starter uses lexical MySQL retrieval. Qdrant indexing, hybrid retrieval, reranking and production-grade language processing remain future implementation work.

## 4. Governed knowledge acquisition

Potential sources include approved DBE policies, product manuals, official website content, forms, checklists, circulars, approved FAQs, authorized APIs and expert-authored knowledge.

Ingestion must register provenance, source owner, authority, effective dates, visibility and version. Files are scanned, extracted, OCR-processed where necessary, normalized, deduplicated, checked for conflicts and split into traceable chunks with page/section metadata.

A DBE subject-matter expert must validate authority, applicability, language quality, access classification and effective period. Only approved and published versions enter active retrieval. Superseded material is removed from active search and retained in the audit history.

**Customer questions are not automatically training truth.** They can contain personal information, misunderstandings or incomplete facts. Use them to identify gaps and improve service. Only reviewed, permissioned and quality-checked material may enter the knowledge base or any future training dataset.

## 5. Core data model

The foundational Prisma model includes:

- Conversation, Message and MessageCitation
- KnowledgeSource, Document and KnowledgeChunk
- KnowledgeEntry and Review
- Feedback and KnowledgeGap
- AuditEvent

A production release should additionally implement identity and authorization entities, document and knowledge-entry versioning, ingestion and embedding jobs, escalation, prompt/model versions, evaluation runs, consent and retention records.

## 6. API surface

- `POST /api/v1/chat` — customer question and grounded/abstained answer with citations.
- `GET /api/v1/knowledge/gaps` — restricted knowledge-gap review.
- `POST /api/v1/feedback` — usefulness rating and optional reason.
- Future restricted endpoints: source registration, ingestion, knowledge review, publish/supersede, escalation and evaluation.

## 7. Security and institutional governance

Use OIDC/SSO for staff and secure customer identity for account-specific services. Apply RBAC plus ABAC for department, ownership, document classification and purpose. Authorization filters must be applied before retrieval, not after generation.

Minimize personal data, redact sensitive identifiers, define retention and deletion policies, encrypt data in transit and at rest, secure secrets, scan dependencies, rate-limit public endpoints and maintain immutable audit records.

The chatbot must not approve or reject financing, make credit decisions, guarantee eligibility, promise approval dates, change loan terms or disclose confidential borrower information. Account-specific requests must use authenticated DBE channels.

## 8. Evaluation gates

Evaluate citation coverage, retrieval Recall@k, source authority correctness, answer correctness, abstention quality, Amharic/English parity, mixed-language robustness, latency, cost and privacy isolation. Model confidence alone is not a release criterion. High-risk test cases should have zero unsupported factual claims.

## 9. Delivery roadmap

1. Foundation: React UI, NestJS API, MySQL/Prisma, pseudonymous conversation capture.
2. RAG MVP: source registry, extraction, chunking, embeddings, Qdrant hybrid retrieval, citations and abstention.
3. Knowledge operations: reviewer workflow, versioning, publishing, question clustering and dashboard.
4. Pilot hardening: SSO, RBAC/ABAC, privacy controls, security tests, language evaluation, observability and DBE integrations.
5. Expansion: authenticated borrower services, WhatsApp/USSD/voice and additional Ethiopian languages after separate quality and risk gates.

## 10. Honest implementation status

The GitHub project is an engineering starter, not a completed enterprise banking chatbot. The mock provider is for local testing only. The current retrieval baseline is lexical; Amharic support is a script heuristic. Production authentication, vector indexing, document ingestion, robust multilingual processing, reviewer UI, security hardening and institutional approval remain required before a live deployment.
