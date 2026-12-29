# LendLoop

> **Borrow what you need. Lend what you don't.**

LendLoop is a privacy-first neighborhood tool-lending board built with **Next.js (App Router)**, **Clerk**, **Convex**, **TypeScript**, and **n8n**. Neighbors list idle tools, request date ranges, approve or decline requests, and receive automated updates and daily overdue return reminders through bidirectionally signed n8n workflows.

---

## Architecture

```mermaid
flowchart LR
  User["Browser (Neighbor / Admin)"]
  Next["Next.js App Router\n(Clerk Middleware)"]
  Clerk["Clerk Auth\n(JWT Issuer)"]
  Convex["Convex Backend\n(Queries / Mutations / HTTP Actions)"]
  DB[("Convex DB\nusers · tools · loans · automationEvents")]
  N8N["n8n Self-Hosted\n(Docker)"]
  ErrWF["n8n Error Handler\nWorkflow"]

  User --> Next
  Next --> Clerk
  Next -- "Authenticated Queries/Mutations\n(Clerk JWT)" --> Convex
  Convex <--> DB
  Convex -- "POST webhook + HMAC-SHA256\n(minimal payload)" --> N8N
  N8N -- "GET /api/internal/overdue-loans\n+ HMAC-SHA256" --> Convex
  N8N -- "POST write-back + idempotencyKey\n+ HMAC-SHA256" --> Convex
  N8N -. "On failure" .-> ErrWF
  ErrWF -- "POST /api/internal/automation-errors\n+ HMAC-SHA256" --> Convex
```

### Key directories

- `src/app/` — Public landing page (`/`), Clerk auth routes (`/sign-in`, `/sign-up`), and protected workspace (`/board`).
- `src/components/` — Modular UI components (browse, my listings, my requests, incoming requests, admin panel, modals, activity badges).
- `convex/` — Schema, server-side RBAC helpers, tool/loan mutations, outbound webhook dispatcher, HMAC-authenticated HTTP router, and idempotent automation event ledger.
- `n8n/workflows/` — Exported, secret-free workflow JSON files (`request-notification.json`, `overdue-reminders.json`, `error-handler.json`).
- `docker-compose.yml` — Local self-hosted n8n configuration.
- `tests/` — Unit tests for HMAC signing, replay protection, date-range validation, state machine transitions, and log secret redaction.

---

## Local Setup

### Prerequisites

- Node.js 22+ and npm
- A [Clerk](https://clerk.com) application (free tier)
- A [Convex](https://convex.dev) project (free tier)
- Docker Desktop (for self-hosted n8n) or an n8n Cloud workspace

### 1. Install dependencies

```bash
npm install
```

### 2. Configure Clerk

1. Create a Clerk app and copy your **Publishable key** and **Secret key**.
2. In Clerk Dashboard → **JWT Templates**, create a new template using the **Convex** preset (name it `convex`).
3. Copy the **Issuer URL** (e.g. `https://your-app.clerk.accounts.dev`).

### 3. Configure app environment variables

```bash
cp .env.example .env.local
```

Fill in `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.

### 4. Start Convex & configure server secrets

```bash
npx convex dev
```

This creates/updates `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL` in `.env.local` and generates `convex/_generated/`.

Generate a strong shared webhook secret (at least 32 random bytes):

```bash
openssl rand -hex 32
```

Set the Convex environment variables:

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://your-app.clerk.accounts.dev"
npx convex env set N8N_WEBHOOK_SECRET "<your-generated-secret>"
npx convex env set N8N_REQUEST_WEBHOOK_URL "http://host.docker.internal:5678/webhook/lendloop-request-event"
```

> **Note:** When testing with local Docker n8n and Convex Cloud, Convex Cloud cannot reach `localhost:5678` directly. Use a temporary tunnel (e.g., `ngrok http 5678` or `cloudflared tunnel --url http://localhost:5678`) or n8n Cloud, and set `N8N_REQUEST_WEBHOOK_URL` to the public HTTPS webhook URL.

### 5. Start self-hosted n8n

```bash
cp n8n/.env.n8n.example n8n/.env.n8n
```

Edit `n8n/.env.n8n` and set:

- `N8N_ENCRYPTION_KEY` (generate a separate 32-byte hex string)
- `LENDLOOP_WEBHOOK_SECRET` (MUST match `N8N_WEBHOOK_SECRET` in Convex)
- `CONVEX_HTTP_URL` (your Convex **`.convex.site`** URL, **not** `.convex.cloud`)

Start n8n:

```bash
docker compose up -d
```

Open `http://localhost:5678`, complete initial owner account setup, then import all three files from `n8n/workflows/`:

1. `error-handler.json` — import first and copy its workflow ID from the URL bar.
2. `request-notification.json` — replace `errorWorkflow` in Workflow Settings with the Error Handler ID and activate.
3. `overdue-reminders.json` — link the same Error Handler workflow in Settings and activate.

> **Important:** The exported JSON files contain **zero secrets or credentials**. All secrets are injected via environment variables (`n8n/.env.n8n`).

### 6. Promote your first admin

Sign in to LendLoop once so your account syncs to Convex (new accounts always default to `role: "user"`), then promote yourself via the internal-only mutation:

```bash
npx convex run users:setRoleByEmail '{"email":"you@example.com","role":"admin"}'
```

### 7. Run the Next.js app

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

---

## Environment Variables Reference

| Variable | Where set | Secret? | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | No | Clerk browser SDK initialization |
| `CLERK_SECRET_KEY` | `.env.local` | Yes | Clerk Next.js server/middleware verification |
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` | No | Convex client endpoint (`*.convex.cloud`) |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | No | Verifies Clerk JWTs inside `convex/auth.config.ts` |
| `N8N_REQUEST_WEBHOOK_URL` | Convex env | No | Target webhook URL for Request Notification workflow |
| `N8N_WEBHOOK_SECRET` | Convex env | **Yes** | Shared HMAC-SHA256 secret (Convex ↔ n8n) |
| `N8N_ALLOWED_CLOCK_SKEW_MS` | Convex env | No | Optional replay window (default `300000` ms) |
| `N8N_ENCRYPTION_KEY` | `n8n/.env.n8n` | **Yes** | Encrypts n8n stored credentials at rest |
| `LENDLOOP_WEBHOOK_SECRET` | `n8n/.env.n8n` | **Yes** | Must match `N8N_WEBHOOK_SECRET` |
| `CONVEX_HTTP_URL` | `n8n/.env.n8n` | No | Base URL for Convex HTTP actions (`*.convex.site`) |
| `NOTIFICATION_WEBHOOK_URL` | `n8n/.env.n8n` | Optional | Optional Slack/Discord/relay URL; blank uses mock log mode |
| `ERROR_ALERT_WEBHOOK_URL` | `n8n/.env.n8n` | Optional | Optional dedicated error alert channel |

---

## Security & Data-Minimization Decisions

### 1. Public surface minimization
`api.tools.listPublic` requires no auth and returns **only** `{ _id, name, category }` for available, non-deleted, non-borrowed tools. No `ownerId`, display names, emails, descriptions, or conditions are sent to the browser.

### 2. Server-enforced RBAC
Every role rule is enforced inside Convex functions (`convex/lib/auth.ts`), never merely hidden in the UI:

| Action | Public | `user` | `admin` |
| --- | :---: | :---: | :---: |
| View available tool name + category | ✅ | ✅ | ✅ |
| Browse full tool catalog & availability | ❌ | ✅ | ✅ |
| Create / edit / delete own listings | ❌ | ✅ | ✅ |
| Delete any listing (soft delete) | ❌ | ❌ | ✅ |
| Create borrow request / cancel own pending | ❌ | ✅ | ✅ |
| Approve / decline / mark returned (own tool) | ❌ | ✅ | ✅ |
| View all platform loans & automation logs | ❌ | ❌ | ✅ |
| Mark/unmark a lender as Trusted Lender | ❌ | ❌ | ✅ |
| Self-promote to `admin` | ❌ | ❌ | ❌ (`internalMutation` only) |

Additional guards:
- New users default to `role: "user"` in `users.syncCurrentUser` — client payloads cannot set `role` or `isTrustedLender`.
- Borrowers cannot borrow their own tools.
- Inclusive date-range overlap detection prevents double-booking a tool.
- Strict loan state-machine transitions (`pending` → `approved`/`declined`/`cancelled`, `approved`/`overdue` → `returned`).
- Neighbor emails are never returned to other users in authenticated queries; only first name + last initial (`"Alex M."`) are shown.

### 3. Bidirectional HMAC-SHA256 webhook signing & replay protection
All machine-to-machine traffic between Convex and n8n is signed using HMAC-SHA256 (`convex/lib/crypto.ts`):

- Headers:
  - `X-LendLoop-Timestamp`: Unix epoch in milliseconds
  - `X-LendLoop-Signature`: `sha256=<hex>`
  - `X-LendLoop-Event-Id`: Event identifier (outbound webhooks)
- Canonical signed message:
  - `POST` requests: `<timestamp>.<rawBody>`
  - `GET` requests: `<timestamp>.GET.<pathWithQuery>`
- Verification enforces:
  - Constant-time string / buffer comparison (`crypto.timingSafeEqual` in n8n; constant-time XOR loop in Convex Web Crypto).
  - Timestamp freshness within a 5-minute window to block replay attacks.
  - Minimum 16-character secret requirement.

### 4. Data-minimized automation payloads
- **Request Notification webhook** sends only `eventId`, `idempotencyKey`, `eventType`, loan dates/status, tool name/category, recipient display name/email/role, and actor display name — no `clerkId`, notes, or full user documents.
- **Overdue Reminders endpoint** returns only loans currently past due and not already reminded on `asOf`, with only borrower/lender display name, borrower email, tool name, and due date.
- **Error logs** scrub bearer tokens, `sha256=` digests, and secret/token/password parameters before persistence or logging.

### 5. Idempotency & failure visibility
- Every write-back to Convex requires an `idempotencyKey` indexed by `automationEvents.by_idempotency_key`:
  - Request notifications: `notif:<eventId>`
  - Overdue reminders: `overdue:<loanId>:<YYYY-MM-DD>`
  - Error reports: `error:<workflowName>:<executionId>`
- Duplicate deliveries return HTTP `200` with `{ duplicate: true }` and **never** create duplicate activity rows or increment `reminderCount` twice.
- Outbound Convex dispatch uses `ctx.scheduler.runAfter(0, ...)` with 3 retry attempts + backoff so user actions remain fast even if n8n is temporarily down.
- All n8n HTTP Request nodes enable `retryOnFail` with `maxTries: 3` and `waitBetweenTries: 2000`.
- Failures trigger the dedicated **Error Handler** workflow, which emits a structured error log and reports a sanitized record back to Convex so admins see failures in the Admin tab.

### 6. HTTP Security Headers
`next.config.ts` disables `X-Powered-By` and sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and a restrictive `Permissions-Policy`.

---

## Testing

Unit tests cover pure cryptographic, replay-protection, date-validation, state-machine, and log-redaction helpers:

```bash
npm test
npm run typecheck
npm run lint
```

---

## What I Would Change to Run This in Production

1. **Email & notification delivery:** Replace the mock log step in n8n with a real transactional provider (e.g., AWS SES, Resend, or Postmark) using n8n encrypted credentials, with SPF/DKIM/DMARC configured and bounce/unsubscribe handling.
2. **Hosting, TLS & secret management:** Run n8n on ECS/Fargate (or Kubernetes) behind HTTPS with a dedicated PostgreSQL database (instead of SQLite), queue mode backed by Redis for scaling, and store secrets in AWS Secrets Manager / SSM Parameter Store with rotation support (dual-secret verification window for zero-downtime HMAC rotation).
3. **Observability & alerting:** Ship structured JSON logs and traces from Next.js, Convex, and n8n to Sentry / Datadog / CloudWatch. Trigger real PagerDuty or Slack alerts from the n8n Error Handler workflow, plus a dead-letter queue (DLQ) for failed webhook deliveries so operators can replay them safely.
4. **Rate limiting & abuse prevention:** Add per-user and per-IP rate limits on borrow request creation, public endpoints, and HMAC HTTP routes (e.g., AWS WAF / Cloudflare + Convex-level throttling), plus CSP headers tuned for Clerk and Convex domains.
5. **Authorization & compliance hardening:** Add full immutable audit logging (actor ID, target ID, before/after state, timestamp) for admin actions, verify Clerk webhooks (`svix` signatures) to handle user deletions/email updates asynchronously, and enforce automated retention/GDPR-style right-to-be-forgotten workflows.
6. **End-to-end tests & CI:** Add GitHub Actions running typecheck, lint, unit tests, and Playwright E2E tests against an ephemeral Convex/Clerk test environment, plus automated verification of n8n workflow JSON schemas (e.g., checking for accidental hardcoded secrets with `gitleaks`).
