# Phase C — Controlled public pilot

Phase C enables **anonymous public chat** only after explicit institutional attestation, with stricter abuse/PII controls, public-only retrieval, metrics, and OIDC PKCE.

## Enabling public pilot (production)

```bash
PUBLIC_PILOT_ENABLED=true
PUBLIC_PILOT_ACKNOWLEDGED=true   # required — sign-off attestation
STAFF_ONLY_MODE=false
AI_PROVIDER=openai-compatible    # mock blocked for public pilot
# plus existing production secrets / DB / approved model config
```

Without both flags, production remains staff-oriented (public `/chat` forbidden).

### Sign-off meaning (`PUBLIC_PILOT_ACKNOWLEDGED`)

Setting this flag attests that security, legal, data-protection, and business owners have approved:

1. Scope limited to **general public information** (no borrower accounts)
2. Only **verified, published, effective** knowledge is live
3. Disclaimer language is accepted
4. Incident / content-takedown path exists
5. Monitoring and rate limits are in place

## Public safety controls

| Control | Behavior |
|---------|----------|
| Retrieval | Public channel uses PUBLIC visibility only |
| PII gate | High-risk messages blocked; raw secrets not stored; redacted gap capture |
| Rate limit | Stricter `PUBLIC_RATE_LIMIT_MAX` on `POST /chat` |
| Message size | `MAX_MESSAGE_CHARS` (default 4000) |
| Disclaimer | Appended to grounded public answers (EN/AM) |
| Grounding | Existing validator still forces abstention when weak |

## Staff path (unchanged)

- `POST /api/v1/chat/staff` + JWT — may retrieve staff-restricted knowledge per ABAC

## Metrics

- `GET /api/v1/metrics` (ADMIN JWT) — counters for public/staff grounded/abstain/PII blocks and latency

## Worker scale-out

```bash
cd apps/api
npm run build
npm run start:worker   # dedicated BullMQ consumer
```

API may still run an in-process worker; use dedicated workers under load.

## OIDC PKCE

Authorization requests include `code_challenge` (S256). Callback supplies `state` to recover `code_verifier`. For multi-instance API, move the PKCE store to Redis.

## Web

Set `VITE_STAFF_ONLY_MODE=false` for the public UI path. Keep staff workspace available for knowledge ops.

## Exit criteria before wider public launch

- [ ] Pen-test findings closed or accepted
- [ ] Human-labeled Amharic sample reviewed
- [ ] Live corpus is official, reviewed content only (remove pilot seed samples)
- [ ] On-call / takedown runbook tested
- [ ] SLO dashboards monitored for 2+ weeks in limited public pilot
