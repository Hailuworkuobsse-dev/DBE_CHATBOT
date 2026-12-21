# P0/P1 RAG and security remediation

This branch applies a focused hardening pass to the existing implementation.

## Changes

### Vector indexing
- Prisma CUID chunk identifiers are no longer sent directly as Qdrant point IDs.
- A deterministic UUID is derived from each chunk ID; the original chunk ID remains in the Qdrant payload and MySQL remains authoritative.
- Reindexing now paginates through all approved chunks whose source is verified instead of stopping at the first batch.
- Department ownership is copied into vector payloads and department-scoped staff retrieval applies a Qdrant-side filter before top-k ranking.
- Qdrant collection dimensions are checked against the configured embedding provider. Production startup fails if the collection cannot be verified.

### Authentication and OIDC
- Public self-registration always creates STAFF accounts. Privileged roles must be provisioned by an administrator or mapped from trusted identity-provider groups.
- OIDC callback requires a valid, unexpired, one-time state value and always sends the matching PKCE verifier.
- OIDC privileged role mapping now uses exact configured group names (OIDC_ADMIN_GROUP, OIDC_REVIEWER_GROUP) rather than substring matching or arbitrary profile role claims.
- The PKCE state store remains in-memory. This is suitable only for a single API instance; use Redis/shared state storage before horizontal scaling.

### Knowledge governance
- Only entries in IN_REVIEW can be reviewed.
- Contributors cannot review their own submissions.
- Review status transition, review record, and audit event are written in one database transaction.
- Conditional status update prevents concurrent reviewers from deciding the same pending version.

### Production configuration
- Production OpenAI-compatible deployments require an embedding model and Qdrant URL. Mock embeddings remain available for development and CI only.
- Qdrant collection vector dimensions are checked at startup.

## Added tests
- Deterministic Qdrant UUID format and stability.
- Independent-review policy (review state, no self-review, valid reviewer).
- Exact OIDC group-to-role mapping.
- Updated production configuration fixtures for embedding and Qdrant prerequisites.

## Required production environment
- AI_PROVIDER=openai-compatible
- AI_BASE_URL, AI_API_KEY, AI_CHAT_MODEL
- AI_EMBEDDING_MODEL and matching AI_EMBEDDING_DIMS
- QDRANT_URL and a collection created with the same vector dimensions
- OIDC_ADMIN_GROUP and OIDC_REVIEWER_GROUP set only to exact groups issued by the trusted DBE identity provider

## Important limitations not solved by this branch
- OIDC PKCE state is still process-local; Redis-backed state and session binding are required for multiple API replicas.
- The current evaluation dataset still needs a larger human-reviewed gold set and tests that exercise the live retrieval/generation pipeline end to end.
- Upload malware scanning, OCR isolation, comprehensive penetration testing, and a full institutional SSO review remain required.
- No claim of production readiness should be made until CI, integration tests, security review, backup restoration, and DBE business-owner acceptance pass.