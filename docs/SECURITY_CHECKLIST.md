# Security checklist (pre-production)

Use before any external or bank-network pilot beyond a closed staff group.

## Identity & access
- [ ] OIDC connected to institutional IdP (or formal exception for local JWT pilot)
- [ ] Public registration disabled
- [ ] ADMIN accounts limited and named
- [ ] Department ABAC evaluated (`DEPT_ABAC`) for staff-restricted content
- [ ] Session/token lifetime appropriate (default 8h)

## Application
- [ ] Strong `JWT_ACCESS_SECRET` (≥32 chars, rotated)
- [ ] TLS terminated at reverse proxy
- [ ] Rate limits tuned for public vs staff routes
- [ ] Upload allowlist + size limits enforced
- [ ] Malware scanning plan (ClamAV or enterprise appliance) documented
- [ ] Mock AI provider disabled in production

## Data protection
- [ ] No borrower systems connected
- [ ] PII redaction policy for knowledge gaps (`privacyReviewed`)
- [ ] Audit log retention defined
- [ ] Backup encryption and access control defined

## RAG safety
- [ ] Review-before-index enforced
- [ ] Grounding validator enabled
- [ ] High-risk evaluation cases pass (approval language, invented rates)
- [ ] Amharic human-label sample reviewed by language + domain SME

## Operations
- [ ] `/health` monitored
- [ ] Log aggregation without secrets/PII
- [ ] Dependency scanning in CI
- [ ] Incident response contact path for bad knowledge publish

## Penetration test
- [ ] External or internal pen-test scoped (auth, upload, IDOR on jobs/entries, injection)
- [ ] Findings triaged before Phase C public pilot
