# Phase B — Hardening

Phase B builds on the Phase A staff pilot with async ingestion, object storage, OIDC scaffolding, ABAC retrieval scope, grounding validation, and Amharic quality foundations.

## Features delivered

### 1. Async ingestion + MinIO/S3
- `ObjectStorageService` (AWS S3 SDK, path-style for MinIO)
- `IngestionQueueService` (BullMQ + Redis worker in-process)
- Upload returns `{ status: QUEUED, jobId }` when queue is up
- Poll `GET /api/v1/ingestion/jobs/:id`
- Docker: `minio` + `minio-init` services

### 2. OIDC scaffolding
- `GET /api/v1/auth/oidc/status`
- `GET /api/v1/auth/oidc/login` → IdP redirect
- `GET /api/v1/auth/oidc/callback` → JWT issue + frontend redirect
- JIT user provisioning from email/profile
- Local password login remains available when OIDC is not configured

### 3. Stronger ABAC
- `resolveRetrievalScope()` applies visibility before retrieval
- Optional `DEPT_ABAC=true` restricts staff-restricted docs by `ownerDept`
- Staff channel required for restricted knowledge

### 4. Grounding validator + reranking
- Score threshold filter + sort
- Blocks approval/rate-style commitments without evidence
- Token-overlap check between answer and evidence
- Forces abstention messages (EN/AM)

### 5. Amharic quality program
- Script detection (am/en/mixed)
- Query normalization + mixed-script expansion
- Privacy risk scoring on user questions
- Human-label schema: `evaluation/am_en_human_labels.json`

### 6. Ops
- Backup/DR runbook: `docs/BACKUP_AND_DR.md`
- Security checklist: `docs/SECURITY_CHECKLIST.md`

## Environment additions

```bash
REDIS_URL=redis://localhost:6379
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY=dbe_minio
S3_SECRET_KEY=dbe_minio_local_password
S3_BUCKET=dbe-knowledge
S3_REGION=us-east-1
INGEST_CONCURRENCY=2
DEPT_ABAC=false
GROUNDING_MIN_SCORE=0.12
GROUNDING_MIN_OVERLAP=2

# OIDC (optional)
OIDC_ISSUER=
OIDC_CLIENT_ID=
OIDC_CLIENT_SECRET=
OIDC_REDIRECT_URI=http://localhost:3000/api/v1/auth/oidc/callback
OIDC_FRONTEND_REDIRECT=http://localhost:5173
OIDC_SCOPES=openid profile email
```

## Explicit non-goals remaining (Phase C+)

- Full institutional SSO hardening (token encryption, PKCE, session store)
- Separate worker process deployment topology
- OCR / antivirus appliance integration
- Cross-encoder neural reranker
- Public internet exposure
