# DBE_CHATBOT

Governed, retrieval-augmented assistant foundation for the Development Bank of Ethiopia (DBE).

> **Status:** Phase C public-pilot controls (v0.5). Not an officially approved DBE service until institutional owners sign off and real approved content is loaded.

## Phases

| Phase | Focus |
|-------|--------|
| **A** | Staff-only pilot, config guards, effective dates, CI |
| **B** | Async ingestion, MinIO, OIDC, ABAC, grounding, Amharic quality |
| **C** | Public pilot gates, PII controls, PKCE, metrics, worker scale-out |

## Public pilot (Phase C)

Anonymous chat stays **off** in production until:

```bash
PUBLIC_PILOT_ENABLED=true
PUBLIC_PILOT_ACKNOWLEDGED=true
STAFF_ONLY_MODE=false
AI_PROVIDER=openai-compatible
```

See [docs/PHASE_C_PUBLIC_PILOT.md](docs/PHASE_C_PUBLIC_PILOT.md).

## Quick start

```bash
cp .env.example .env
docker compose -f infra/docker-compose.yml up -d
cd apps/api && npm install
npx prisma generate && npx prisma migrate dev
npm run seed && npm run start:dev
# optional dedicated worker:
# npm run build && npm run start:worker
cd apps/web && npm install && npm run dev
```

## Docs

- [Phase A](docs/PHASE_A_PILOT.md) · [Phase B](docs/PHASE_B_HARDENING.md) · [Phase C](docs/PHASE_C_PUBLIC_PILOT.md)
- [Backup & DR](docs/BACKUP_AND_DR.md) · [Security checklist](docs/SECURITY_CHECKLIST.md)

## Governance

Only approved, in-force, authorized knowledge may answer. Abstain when evidence is weak. No credit decisions. Public channel never searches staff-restricted knowledge. PII must not be solicited or retained in public chat.
