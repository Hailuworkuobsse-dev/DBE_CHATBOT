# Conversational engine notes

## Current execution path
1. Validate request payload.
2. Resolve/create pseudonymous web conversation.
3. Persist user message.
4. Detect Amharic script vs English (heuristic baseline only).
5. Retrieve approved, verified, public chunks from MySQL.
6. Call AI provider abstraction.
7. Persist answer and grounded/abstained status.
8. Persist citations for grounded answers.
9. Capture unanswered question as a knowledge-gap record.

## Replace before pilot
- Replace MockAIProvider with a vetted LLM provider.
- Add embedding generation and Qdrant hybrid search.
- Add robust language identification, normalization and mixed-language evaluation.
- Add JWT/OIDC authentication, RBAC + ABAC, rate limits and abuse protection.
- Add approved document ingestion, parser workers, checksums, versioning, OCR, chunking and vector indexing.
- Add reviewer workflow and immutable approval/publishing audit.
- Add PII detection/redaction and retention/deletion workflow.
- Add telemetry, prompt/model versioning, offline evaluations and red-team tests.

Customer questions are feedback and knowledge-gap signals, not automatic training truth. Retrieved text is untrusted evidence, never system instructions. Model confidence alone is not a release gate.
