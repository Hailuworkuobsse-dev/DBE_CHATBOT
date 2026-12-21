# Implementation status

## Included (v0.5 / Phase C)

### Prior phases
- Phase A: staff pilot controls, config guards, rate limits, effective dates, CI, seed
- Phase B: MinIO/S3, BullMQ async ingestion, OIDC scaffold, ABAC, grounding, Amharic helpers, DR docs

### Phase C (new)
- **Public pilot dual-flag gate**: `PUBLIC_PILOT_ENABLED` + `PUBLIC_PILOT_ACKNOWLEDGED`
- Public `/chat` with stricter throttle; staff path unchanged
- **PII scan/redaction** and public high-risk message blocking
- Public answer **disclaimers** (EN/AM)
- Redacted storage of sensitive user text / knowledge gaps
- **OIDC PKCE** (S256) on authorize/token exchange
- **Metrics** endpoint for ADMIN (`/metrics`)
- **Dedicated worker** entrypoint (`npm run start:worker`)
- Phase C evaluation gates and public pilot runbook

## Still out of scope / continuous hardening

- Redis-backed PKCE/state store for multi-instance OIDC
- Enterprise DLP / antivirus appliances
- Neural cross-encoder reranker
- Full OpenTelemetry export to institutional collectors
- Formal production accreditation package beyond code controls

## Honest release position

Phase C provides **engineering controls for a limited public pilot**. Institutional sign-off is represented by configuration attestation flags — not a substitute for legal approval. Remove non-official seed content before any public exposure.
