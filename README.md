# NestJS Fintech & Marketplace Reference API

Production-style reference architecture built with **NestJS**, **PostgreSQL**, **Prisma**, **Swagger/OpenAPI**, **Docker Compose**, and **Jest + Supertest**.

Designed to demonstrate the backend patterns behind multi-role fintech APIs and B2B marketplace sourcing workflows without exposing private employer source code.

## Architecture & Guarantees

```
Client / Swagger UI (/docs)
   │
   ▼
Global ValidationPipe (whitelist + forbidNonWhitelisted)
   │
   ├── AuthModule ──► Access JWT (15m) + Hashed Refresh Token Rotation + Reuse Detection
   │
   ├── QuotationsModule (RFQ)
   │      ├── Tiered Vendor Matching (verified vendors in category, capped at 8, 48h TTL)
   │      ├── One quote per vendor per RFQ (UNIQUE quotation_id + vendor_id)
   │      └── Atomic Quote Acceptance ($transaction + optimistic state guard)
   │
   └── TransactionsModule
          ├── Idempotency-Key enforcement (safe retry replay without double charges)
          └── Role-based + Service-level IDOR scoping (BUYER/VENDOR scoped to JWT user.id)
```

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

- **API Base:** `http://localhost:4000/api/v1`
- **Swagger UI:** `http://localhost:4000/docs`
- **Healthcheck:** `GET http://localhost:4000/api/v1/health`

## Local Development

```bash
pnpm install
npx prisma generate
npx prisma migrate dev
pnpm prisma:seed
pnpm start:dev
```

## Testing & Verification

```bash
pnpm typecheck   # TypeScript strict check
pnpm test        # Jest unit specs (Guards, RFQ matching/state transitions, Idempotency/IDOR)
pnpm test:e2e    # Supertest HTTP contract & ValidationPipe specs
pnpm build       # Production NestJS build
```

## Key Endpoints

| Method | Path | Auth / Role | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public | Liveness check |
| `POST` | `/api/v1/auth/register` | Public | Register buyer or vendor |
| `POST` | `/api/v1/auth/login` | Public | Issue access + refresh tokens |
| `POST` | `/api/v1/auth/refresh` | Public | Rotate refresh token pair |
| `POST` | `/api/v1/auth/logout` | Bearer | Revoke active refresh tokens |
| `POST` | `/api/v1/quotations` | `BUYER`, `ADMIN` | Create RFQ & invite up to 8 verified vendors |
| `POST` | `/api/v1/quotations/:id/quotes` | `VENDOR` | Submit quote for invited RFQ |
| `POST` | `/api/v1/quotations/:id/quotes/:quoteId/accept` | `BUYER`, `ADMIN` | Atomically accept quote & reject siblings |
| `POST` | `/api/v1/transactions` | `ADMIN`, `OPERATOR`, `BUYER` | Create idempotent transaction (`Idempotency-Key`) |
| `GET` | `/api/v1/transactions` | Authenticated | Role-scoped transaction history |
