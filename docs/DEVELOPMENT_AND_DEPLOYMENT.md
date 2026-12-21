# Development and deployment guide

## Prerequisites
- Node.js 20+, npm 10+, Docker
- A DBE-approved AI provider endpoint for real model responses (optional for local mock mode)

## Start infrastructure
```bash
docker compose -f infra/docker-compose.yml up -d
```

## API
```bash
cd apps/api
npm install
cp ../../.env.example .env
npx prisma generate
npx prisma migrate dev --name init
npm run start:dev
```
API: http://localhost:3000/api/v1

## Web
```bash
cd apps/web
npm install
npm run dev
```
Web: http://localhost:5173

## Provider configuration
The default provider is `mock`, for local integration testing only. For an approved OpenAI-compatible endpoint, set `AI_PROVIDER=openai-compatible`, `AI_BASE_URL`, `AI_API_KEY` and `AI_CHAT_MODEL`.

Do not send confidential DBE/customer data to an AI provider until DBE has completed vendor, privacy, security, residency and procurement approvals.

## Current implementation boundary
This starter demonstrates persistence, approved-public retrieval, provider abstraction, citations, abstention and question-gap capture. It does not yet implement production authentication, vector embedding/indexing, document extraction, reviewer UI or secure internal staff knowledge isolation. These are release blockers.
