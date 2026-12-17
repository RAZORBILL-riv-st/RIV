# Razorbill Internal Platform (`RIV`)

Unified web platform for **Razorbill** — combining a public consultation & marketing site, an internal studio operations CRM and delivery hub, and a multi-tenant gallery core backed by client-owned AWS S3 or Cloudflare R2 storage.

## Architecture

1. **Public Marketing & Consultation Site** (`/`, `/about`, `/services`, `/solutions`, `/how-it-works`, `/book-consultation`, `/contact`, `/faq`, `/privacy`, `/terms`)
   - Captures consultation and contact enquiries directly into PostgreSQL (`POST /api/public/leads`) with URL/email validation and IP rate limiting.
2. **Internal Operations Hub** (`/ops`, `/ops/projects`, `/ops/ledger`)
   - Lead discovery tracking, 7-stage delivery pipeline with tenant provisioning handoff, 50/50 partner profit-sharing ledger, and support ticketing (`RAZORBILL_SUPER_ADMIN` / `RAZORBILL_OPS_MANAGER`).
3. **Central Multi-Tenant Gallery Core** (`/platform`, `/platform/tenants/[id]`, `/platform/monitoring`)
   - Studio tenant provisioning, BYO AWS S3 (Access Keys or IAM Role ARN + `ExternalId`) and Cloudflare R2 connections, album prefixes with presigned upload/read URLs, per-tenant RBAC permission matrix, storage/egress quotas, backup manifest snapshots, error telemetry, and audit logs.

## Tech Stack

- **Framework**: Next.js 15 (App Router, React 19, TypeScript)
- **Styling**: Tailwind CSS
- **Database**: PostgreSQL / Supabase (`pg`)
- **Object Storage**: AWS SDK v3 (`@aws-sdk/client-s3`, `@aws-sdk/client-sts`, `@aws-sdk/s3-request-presigner`)
- **Testing**: Node test runner via `tsx --test`

## Project Structure

```text
├── db/
│   ├── schema.sql          # Idempotent PostgreSQL / Supabase DDL
│   ├── seed.ts             # Schema bootstrap helper
│   └── setup.ts            # CLI database initializer (`npm run db:setup`)
├── public/
│   └── brand/              # Razorbill monochrome wordmarks & marks
├── src/
│   ├── app/
│   │   ├── api/            # Route handlers (auth, health, public, ops, platform, tenants)
│   │   ├── ops/            # Internal CRM, projects, and ledger UI
│   │   ├── platform/       # Multi-tenant core, tenant detail, monitoring UI
│   │   └── ...             # Public marketing, consultation, and RIV login pages
│   ├── components/         # Shared shells, auth context, 3D monochrome canvas widgets
│   └── lib/                # Auth, AES-256-GCM crypto, DB pool, storage, validation
├── tests/                  # Unit & security regression tests
├── .github/workflows/      # GitHub Actions CI (`typecheck`, `test`, `build`)
├── next.config.ts          # Security headers & CSP configuration
└── SECURITY.md             # Security architecture & vulnerability policy
```

## Getting Started

### 1. Configure Environment

Copy `.env.example` to `.env.local` and provide your PostgreSQL/Supabase connection string and a 32-byte encryption key:

```bash
cp .env.example .env.local
```

Generate a 32-byte hex key for `RAZORBILL_ENCRYPTION_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2. Install & Initialize Database

```bash
npm install
npm run db:setup
```

### 3. Run Locally

```bash
npm run dev
```

The app runs on `http://localhost:3333`. On a fresh database, visit `/riv-login` to bootstrap the initial `RAZORBILL_SUPER_ADMIN` account.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js Turbopack dev server on `localhost:3333` |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server on `localhost:3333` |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run unit and security tests (`tsx --test tests/*.test.ts`) |
| `npm run db:setup` | Apply idempotent PostgreSQL schema from `db/schema.sql` |
