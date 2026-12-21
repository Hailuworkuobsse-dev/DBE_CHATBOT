# Implementation status

## Included (v0.4 / Phase B)

### Phase A (retained)
- Staff-only pilot mode, registration lockdown, production config guards
- Rate limiting, security headers, structured logs, health endpoints
- Effective-date retrieval filters, review-before-index
- Pilot seed + CI evaluation gates

### Phase B (new)
- **MinIO/S3 object storage** for uploaded originals (`storageKey` on documents)
- **BullMQ async ingestion** with job status APIs (`QUEUED` → `PROCESSING` → `COMPLETED|FAILED`)
- **OIDC scaffolding** (login/callback/JIT provision) alongside local JWT
- **ABAC retrieval scope** (visibility + optional department filter via `DEPT_ABAC`)
- **Grounding validator + score reranking** (overlap check, forbidden commitment patterns)
- **Amharic quality helpers** (script detection, mixed-query expansion, privacy risk score)
- Human-label schema for EN/AM evaluation program
- Backup/DR runbook and security checklist docs

## Not yet implemented / Phase C+

- Production SSO hardening (PKCE, private key JWT, session revocation list)
- Dedicated worker deployment (currently in-process BullMQ worker)
- OCR, antivirus appliance, cross-encoder rerank
- Full OpenTelemetry metrics/traces export
- Public pilot after institutional sign-off

## Honest release position

Phase B is **hardened internal pilot** infrastructure. It is not a completed enterprise banking assistant. Seed/sample knowledge is non-official. Connect OIDC, approved models, and real reviewed corpus before wider staff rollout.
