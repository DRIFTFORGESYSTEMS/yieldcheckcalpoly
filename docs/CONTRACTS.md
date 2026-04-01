# API & platform contracts (v0.4.10 — draft)

*Skeleton (all sections required; fill TBDs as you decide): §1 Auth · §2 Tenancy · §3 API errors · §4 Logging / correlation ID · §5 Versioning & base URL · §6 Env vars (server vs public) · §7 v1 endpoints + example JSON · §8 B2B risks & ops · §9 Changelog.*

### Prime directive (v0.3 family)

1. **Read this file first.** Implement only what matches it. Any API, auth, tenancy, or env change → update **`docs/CONTRACTS.md` in the same change** (same PR).
2. **Optional rationale:** `docs/DECISIONS.md` — short “we chose X because …” entries.
3. **Scope:** `platform/` = server truth: auth, DB, tenancy, audit, integrations, `/api/v1`. `apps/*` must **not** duplicate tenant/auth logic; they call documented APIs only.
4. **Ownership:** Platform work **owns `platform/` and `docs/CONTRACTS.md`** for anything the API promises; app agents **only consume** the contract.
5. **Two database tracks** — do **not** apply both tenant/vault models to the **same** DB without reconciling (see `platform/supabase/README.md`):
   - **`platform/src/db/migrations/`** — plain Postgres for the **Node/Fastify** API (`npm run db:migrate`).
   - **`platform/supabase/migrations/`** — Supabase-only `tenants` + `vault_entries`, RLS, JWT `partner_id`, **no `service_role`** on those tables (Data Sovereignty Pledge).
6. **Supabase vault:** JWTs MUST carry **`partner_id`** in `app_metadata` or `user_metadata` (see comments in that migration).
7. **Platform build order (when extending):** health + ready + request id + errors → DB → tenant enforcement → auth → audit → product API slice.
8. **Handoff — spec pass:** Re-read this doc vs code; list violations; fix **code or doc**. Commit/push at stable boundaries; use **Conventional Commits** (`feat(platform):`, `docs:`, …).

## Start here (boss / planner + all agents)

**Goal:** Move MVPs to **B2B-grade** products: your cloud, **tenant-safe** data, no credential leaks in the browser, **observability** (you know when things break), **repeatable deploys**, **login + audit trail**, and a **legal/security posture that matches reality**.

**Repo layout (do not use a top-level folder named `main`):**

- `platform/` — shared backend: auth, DB, tenancy, audit, **server-side** API keys and integrations.
- `apps/<product>/` — each product UI (e.g. `noterelay`, `closedoc`); **no privileged secrets** in the browser.

Open **one Cursor workspace at the repo root** so `platform/` and `apps/*` stay visible.

**Single source of truth (non-negotiable):** This file is the contract for auth, tenancy, errors, env classification, and v1 APIs. **Chats forget; the file does not.** Every agent reads this first. Any API, auth, tenancy, or env contract change → update **`docs/CONTRACTS.md` in the same change** (or immediately after). Optional rationale log: **`docs/DECISIONS.md`** (“we chose X because …”).

**Planner coordination (non-negotiable):**

1. **`docs/CONTRACTS.md` wins.** If agents disagree, update the doc **once**, then everyone follows it.
2. **One “first API slice”.** Platform builds it; **one pilot app** uses it first; the other two **wait** or do **UI-only prep** (no new unofficial APIs).
3. **Before merge / big handoff — “spec pass”:** re-read `docs/CONTRACTS.md` vs code; fix doc or code until they match.

**Agent setup (recommended):**

| Role | Responsibility |
|------|----------------|
| **Boss / planner** | Milestones, refines this doc, breaks work into small steps. |
| **Platform** | Implements `platform/` to the contract. |
| **One chat per app** | Implements `apps/<name>/` to the contract. |
| **Spec enforcer** | After large sessions, when switching agents, or before merge: re-read `docs/CONTRACTS.md`, list violations, fix **doc or code**. |

**Build order (saves rework):**

1. Planner: architecture + `CONTRACTS.md` v0 (TBDs OK; **one naming scheme**).
2. Platform: API + DB + **tenant isolation** + auth + **audit on mutations**.
3. Pick **one** app first; migrate it to the API (then copy the pattern).
4. Reliability: HTTPS, backups + **tested restore**, logging + alerts, CI/CD.
5. Hardening: validation, rate limits, dependency audits.
6. Corporate surface: admin export / data access if UI is down; terms / DPA / SLA when real buyers appear — **must match what you actually run**.

**Model use (rule of thumb):** Prefer a stronger model for **trust boundaries**, **contracts**, and **first time we do X**; routine UI wiring can follow patterns already fixed here.

**Pilot (locked for first slice):** **`noterelay`** is the first app to integrate; platform pilot resource is **`/api/v1/notes`** (tenant-scoped CRUD below). **Pending:** primary cloud/host (if any).

---

## 1. Auth method

### Options (tradeoffs)

| Approach | Pros | Cons |
|----------|------|------|
| **Cookie-based session** (httpOnly, SameSite, CSRF for mutations) | No tokens in JS; natural B2B SSO extension | CORS/cookie domain care; needs solid CSRF story |
| **Bearer JWT (access + refresh)** | Simple for SPAs/mobile | Refresh in browser storage is sensitive; short-lived access tokens required |
| **OAuth2/OIDC (IdP)** | Enterprise SSO, SCIM later | More moving parts; still need session or token handling in app |

### Default until IdP is chosen (recommended)

- **Browser clients:** httpOnly **session cookie** after credential/OIDC exchange; **no long-lived secrets in `localStorage`**.
- **Machine clients:** OAuth2 **client credentials** or API keys **scoped per tenant**, stored server-side only; never shipped to frontends.
- **Transport:** HTTPS only; `Secure` cookies in production.

### Request shape

- **Session:** browser sends cookies; no `Authorization` header required for same-site UI.
- **Bearer (automation only):** `Authorization: Bearer <access_token>` is the **intended** shape for machine clients once implemented.
- **Node API (current):** only **cookie sessions** are validated (`df_sid`). **`Authorization: Bearer` is not implemented** in this stack yet; automation must use a session until a Bearer/API-key slice is added and documented here.

*Revise this section after cloud + IdP choice.*

---

## 2. Tenancy rules

1. **Every tenant-scoped row** in the data model MUST include a stable `tenant_id` (UUID or opaque string). No “global” user-owned rows without tenant unless explicitly documented as platform-internal.
2. **Resolution order** (recommended):  
   - Authenticated principal carries `tenant_id` (or list of allowed tenants).  
   - Optional header for **explicit tenant context** when the user has multiple memberships: `X-Tenant-Id: <uuid>` MUST match one of the principal’s allowed tenants or the request is **403**.
3. **Enforcement:** all queries/filters go through a single data-access layer that **injects** `tenant_id`; raw SQL without tenant predicate is forbidden in product code paths.
4. **Cross-tenant IDs** in URLs (e.g. `/api/v1/tenants/:tid/...`) MUST be validated against the principal; never trust client-supplied tenant alone.
5. **Audit:** mutations log `tenant_id`, `actor_id`, and correlation id (see §4).

---

## 3. API error format

All non-2xx JSON responses SHOULD use this envelope (field names stable for clients):

```json
{
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "Human-readable summary for operators and support.",
    "request_id": "01jqxyz..."
  }
}
```

- **`code`:** machine-stable string (SCREAMING_SNAKE_CASE). Document new codes in this file.
- **`message`:** safe for logs and UI; no stack traces in production responses.
- **`request_id`:** same value as `X-Request-Id` response header when present.

**HTTP status mapping (v1 baseline):**

| Status | Typical `code` examples |
|--------|-------------------------|
| 400 | `VALIDATION_ERROR`, `BAD_REQUEST` |
| 401 | `UNAUTHENTICATED`, `UNAUTHORIZED` |
| 403 | `FORBIDDEN`, `TENANT_MISMATCH` (wrong tenant/partner scope — **prefer `TENANT_MISMATCH`**), other `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT` |
| 429 | `RATE_LIMITED` |
| 500 | `INTERNAL_ERROR` |
| 503 | `SERVICE_UNAVAILABLE` |

### 401 Unauthorized (missing or invalid credentials)

Use when there is no valid session/token or the principal cannot be resolved. HTTP status **401**; JSON `code` **`UNAUTHENTICATED`** (machine-stable). The HTTP reason phrase is “Unauthorized”; do not expose **why** auth failed beyond safe generic text.

```json
{
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Unauthorized.",
    "request_id": "01jqxyz..."
  }
}
```

### 403 Forbidden — tenant mismatch

Use when the caller is authenticated but may not access the **tenant/partner** context of the resource (wrong `X-Tenant-Id`, resource bound to another partner, etc.). HTTP status **403**; JSON `code` **`TENANT_MISMATCH`**.

```json
{
  "error": {
    "code": "TENANT_MISMATCH",
    "message": "You do not have access to this tenant or partner scope.",
    "request_id": "01jqxyz..."
  }
}
```

Validation detail (optional extension):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "One or more fields are invalid.",
    "request_id": "01jqxyz...",
    "details": [
      { "field": "email", "issue": "invalid_format" }
    ]
  }
}
```

### 429 Too Many Requests — rate limit

Global and per-route rate limits use the same envelope; **`message`** includes a retry hint. Response header **`X-Request-Id`** matches **`error.request_id`**.

```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "Rate limit exceeded, retry in 1 minute",
    "request_id": "01jqxyz..."
  }
}
```

---

## 4. Logging & correlation ID

1. **Inbound:** If the client sends `X-Request-Id` (or `X-Correlation-Id`), the platform MUST use it as the request id; otherwise generate a **UUID v7 or ULID** (opaque, sortable preferred).
2. **Outbound response:** Always set `X-Request-Id` to the same value used in logs and in `error.request_id`.
3. **Structured logs:** JSON lines preferred; every log line for a request includes at minimum: `request_id`, `tenant_id` (if resolved), `method`, `path` (template if routed), `status`, `duration_ms`.
4. **Propagation:** background jobs and outbound HTTP calls SHOULD forward `X-Request-Id` or a child `correlation_id` in headers for traceability.

---

## 5. Versioning & base URL

- **Prefix:** `/api/v1` for all product APIs served by `platform/`.
- **Breaking changes:** new major version (`/api/v2`) or explicit deprecation window documented here.
- **Production:** HTTPS only; **clear errors** (§3); **no silent data loss** — failed writes surface as errors with `request_id`.

---

## 6. Environment variables

Document every new variable here with **server** vs **public** scope. Platform agents implement server-side names; app agents only use **public** names in frontends.

### Rules

| Rule | Detail |
|------|--------|
| **Secrets only on the server** | DB URLs, signing keys, integration API keys, session secrets — never in client bundles. |
| **No `VITE_*` for privileged operations** | **Privileged** Driftforge behavior — platform **login**, **sessions**, **tenant-scoped `/api/v1` data**, DB, signing secrets — uses **only** server-side `platform/` env vars. **`VITE_*` must never gate those.** |
| **`VITE_*` is always public** | Vite inlines `import.meta.env.VITE_*` into the **client bundle** (anyone can read it). Do not put passwords, session secrets, or **production** third-party master keys there. |
| **Tenant context** | Derived from session + validated membership; **do not trust** `tenant_id` in a JSON body alone for authorization (see §2). |

### Platform (`platform/`) — Node API (`npm run dev` in `platform/`)

| Variable | Scope | Description |
|----------|-------|-------------|
| `DATABASE_URL` | **server** | Postgres URL for the platform API (users, tenants, memberships, `notes`, `audit_events`; sessions are cookie-backed, not stored in this DB). **Production / cloud:** Driftforge uses **Supabase Pro** with the **pooler** URI (e.g. **AWS-1** region pooler); see §6 “Supabase Pro — platform database” and `platform/.env.example`. |
| `SUPABASE_KEY` | **server** | Optional; Supabase API key when this service calls Supabase APIs — **server-only**; set on **Render** (or host) if used. Parsed in `loadEnv()` / `thirdPartySecrets()`. |
| `SESSION_SECRET` | **server** | Cookie session signing secret; **min 32 characters** |
| `NODE_ENV` | **server** | `development` \| `production` \| `test` |
| `PORT` | **server** | Optional; **Render** and many PaaS set this. Listen port resolution: **`PORT`** → **`PLATFORM_PORT`** → **`3000`** (`platform/src/index.ts`). |
| `PLATFORM_PORT` | **server** | HTTP listen port when **`PORT`** is unset (default **`8080`** in env schema; local dev). |
| `LOG_LEVEL` | **server** | Pino log level (`info`, `debug`, …) |
| `PLATFORM_PUBLIC_ORIGIN` | **server** | Canonical public origin (e.g. `https://app.example.com`); merged into CORS allowlist when set |
| `PLATFORM_CORS_ORIGIN` | **server** | Optional comma-separated extra origins for credentialed browser clients |
| `PLATFORM_PREPEND_API_PREFIX` | **server** | Optional; set to **`1`** or **`true`** when the reverse proxy forwards requests **without** the `/api` path segment (Fastify rewrites the URL to add `/api` before routing). See `platform/.env.example`. |
| `PLATFORM_BOOTSTRAP_EMAIL` / `PLATFORM_BOOTSTRAP_PASSWORD` | **server** | Optional; `npm run db:seed` creates/updates that user |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | **server** | Optional integrations; never expose to clients |
| `PARTNER_PORTAL_CAPACITY_GREEN` | **server** | Optional; `#RRGGBB` hex for partner portal fulfillment “green” (see `/api/v1/partner-portal/theme`). |
| `EXAMPLE_VENDOR_API_KEY` | **server** | Placeholder pattern for future vendors (see `thirdPartySecrets()` in code) |

### Supabase Pro — platform database (cloud-connected)

The **Node/Fastify** platform stores all **`platform/src/db/migrations/`** tables in **Supabase Pro** Postgres (users, tenants, memberships, notes, audit, `schema_migrations`, etc.). This is **separate** from the optional **vault** SQL under `platform/supabase/migrations/` (RLS / `partner_id`) — do not apply both **conflicting** tenant models on one database without reconciliation.

| Topic | Detail |
|-------|--------|
| **`DATABASE_URL`** | Copy from **Supabase Dashboard → Project Settings → Database → Connection string**, using the **pooler** URI (Driftforge currently uses the **AWS-1** pooler as offered in the dashboard). Prefer the mode Supabase labels for **transaction** / **server** workloads when connecting from a long-running Node process. |
| **SSL** | Use **`?sslmode=require`** on the URL if not already included. |
| **Username** | Pooler URIs often use **`postgres.[project-ref]`** as the user — use the **exact** string from the dashboard, not a guess. |
| **Migrations** | Run **`npm run db:migrate`** (dev) or **`npm run db:migrate:prod`** (built image) with this **`DATABASE_URL`**; never commit **`.env`**. |
| **Backups** | Rely on **Supabase Pro** backup / PITR features; schedule a **restore drill** before promising B2B RPO. |

### Browser apps (`apps/<product>/`, e.g. Vite)

| Variable | Scope | Description |
|----------|-------|-------------|
| `VITE_PLATFORM_API_URL` | **public** (bundled) | Absolute origin of the platform **Node** host (scheme + host + optional port), **no** trailing slash and **no** `/api` suffix (paths are built as `/api/v1/...` on that host). Omit for **production** on DigitalOcean when the static site and API share one app origin — NoteRelay then uses `window.location.origin + "/api"`. Local dev: leave unset and use the Vite **`/api` proxy** (`apps/noterelay/vite.config.js`). |

*Add rows as products need non-secret public config only.*

### Optional — bundled third-party LLM keys (not privileged)

These variables are **optional** app features only (translation, client-side AI helpers). They are **not** used for Driftforge **authentication**, **cookies**, or **tenant-scoped platform APIs** — those use **`platform/`** server env and HTTP-only session cookies. Because values are **bundled**, use **dev / restricted** vendor keys only; for production, **prefer** calling vendors from **`platform/`** with **`ANTHROPIC_API_KEY`** (or future server proxies) instead of `VITE_*`.

| Variable | App | Scope | Purpose |
|----------|-----|-------|---------|
| `VITE_GROQ_API_KEY` | `noterelay` | **public** (bundled) | Optional **Translate** tab (Groq). Omit for all other Noterelay behavior (including **Driftforge cloud** notes via `/api/v1`). Documented in `apps/noterelay/.env.example`. |
| `VITE_ANTHROPIC_API_KEY` | `framelogicpro` | **public** (bundled) | Optional client-side Anthropic headers. **Production:** avoid; use server-side pattern. Documented in `apps/framelogicpro/.env.example` and README. |

### Supabase (`platform/supabase/migrations/`)

When using **Supabase Postgres** for partner vault data (see scaffold migration there):

| Rule | Detail |
|------|--------|
| **JWT `partner_id`** | End-user JWTs MUST include `partner_id` in `app_metadata` or `user_metadata` for RLS to resolve `current_partner_id()`. |
| **Data Sovereignty Pledge** | Application code MUST NOT query `public.tenants` or `public.vault_entries` with the **service_role** key; migrations **REVOKE** privileges on those tables from `service_role`. Operational access uses the `postgres` / dashboard superuser or backups — not app-layer service keys. |

The **DRIFTFORGE Company Bible** is maintained outside this repository; align pledge language there with what you actually deploy.

---

## 7. v1 endpoint list (initial stub)

*Expand as platform is implemented. Example JSON is illustrative.*

### Health

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Minimal liveness `{ "status": "ok" }` (no auth); excluded from global rate limit; suitable for **Render** health checks / keep-warm pings |
| GET | `/api/v1/health` | Liveness (no auth) |
| GET | `/api/v1/health/ready` | Readiness (DB, deps) |

**Example: GET `/health`**

```json
{ "status": "ok" }
```

**Example: GET `/api/v1/health`**

```json
{
  "status": "ok",
  "service": "platform"
}
```

**Example: GET `/api/v1/health/ready`** (success)

```json
{
  "status": "ok",
  "service": "platform",
  "database": "up"
}
```

Failure: **503** `SERVICE_UNAVAILABLE` with §3 envelope (e.g. message `"Database unavailable"`).

### Partner portal (public theme)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/partner-portal/theme` | **No auth.** Returns JSON for the static `apps/partner` UI: `capacity_green` (`#RRGGBB`) for fulfillment “green” accents. **Cache:** `Cache-Control: public, max-age=300`. Server default `#00D4B4`; override with **`PARTNER_PORTAL_CAPACITY_GREEN`** (§6). |

**Example: GET `/api/v1/partner-portal/theme`**

```json
{ "capacity_green": "#00D4B4" }
```

### Auth / session (shape TBD with IdP)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/auth/login` | Establish **httpOnly cookie** session (email/password until OIDC; §1) |
| POST | `/api/v1/auth/logout` | End session |
| POST | `/api/v1/auth/active-tenant` | Set the session **active** tenant (must be an existing membership) |
| GET | `/api/v1/auth/me` | Current principal + tenant memberships |

**Example: POST `/api/v1/auth/login`**

Request body (`application/json`):

```json
{
  "email": "user@example.com",
  "password": "string",
  "tenant_id": "550e8400-e29b-41d4-a716-446655440000"
}
```

- `tenant_id` is optional; when set, it becomes the active tenant only if the user is a member. Wrong membership → **403** `TENANT_MISMATCH`.
- Response: **204 No Content**; session cookie `df_sid` is set.

**Example: POST `/api/v1/auth/active-tenant`**

Request body:

```json
{ "tenant_id": "550e8400-e29b-41d4-a716-446655440000" }
```

Response: **204 No Content** on success. Sets the session active tenant for subsequent requests that do not send `X-Tenant-Id`.

**Example: GET `/api/v1/auth/me`**

`user.id`, tenant `id` values, and `active_tenant_id` are **UUIDs** (Postgres `gen_random_uuid()`), not prefixed opaque strings.

- **`user.role`** is the **platform** role on `users.role`: `user` \| `admin` \| `owner` (default `user`). Distinct from each **`tenants[].role`**, which is **tenant membership** (`admin` \| `member`, etc.) on `tenant_memberships.role`.
- **`user.slug`** and **`tenants[].slug`** are optional URL handles on `users.slug` / `tenants.slug` (unique when set, lowercase hyphenated pattern for new tenant slugs).

```json
{
  "user": {
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "email": "user@example.com",
    "role": "user",
    "slug": "acme-jane",
    "created_at": "2026-03-28T10:00:00.000Z"
  },
  "tenants": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Acme Corp",
      "slug": "acme-corp",
      "role": "admin",
      "created_at": "2026-03-01T12:00:00.000Z"
    }
  ],
  "active_tenant_id": "550e8400-e29b-41d4-a716-446655440000"
}
```

`active_tenant_id` is **`null`** when the user has **no** tenant memberships (or after session repair when none exist).

**Enterprise data model:** Migration **`004_enterprise_core.sql`** — `audit_logs` uses **`organization_id`** → **`tenants.id`** (the parameter name in code is still “organization” only where it matches that **column**; TypeScript models use **`Tenant`** / **`tenantSchema`** for the `tenants` table). Migration **`005_user_tenant_slug.sql`** — **`users.slug`**, **`tenants.slug`**. **`organization_settings`** holds optional `backup_email` and `backup_frequency` (`off` \| `daily` \| `weekly` \| `monthly`). **`isAdmin`** requires **`users.role === 'admin'`** or **`'owner'`**. **`npm run promote-user -- <email>`** sets **`users.role`** to **`owner`**.

### Tenants (admin)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/tenants` | List tenants for principal |
| POST | `/api/v1/tenants` | Create tenant; body `name` (required), **`slug`** optional (lowercase `a-z0-9` segments separated by `-`) |
| GET | `/api/v1/tenants/:tenantId/export` | **Tenant admins only:** download **ZIP** (`application/zip`) containing `notes.csv` and `audit_events.csv` for that tenant. Emits audit `tenant.export`. **403** `TENANT_MISMATCH` if not a member; **403** `FORBIDDEN` if member but not `role: admin`. Stricter rate limit than global default. |

**Example: GET `/api/v1/tenants`**

```json
{
  "items": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Acme Corp",
      "slug": "acme-corp",
      "role": "admin",
      "created_at": "2026-03-01T12:00:00.000Z"
    }
  ]
}
```

### Audit (read)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/audit/events` | Paginated audit log for active tenant |

**Example: GET `/api/v1/audit/events?page_size=20`**

`id`, `tenant_id`, and `actor_id` are **UUIDs** where applicable (`actor_id` may be `null`).

```json
{
  "items": [
    {
      "id": "11111111-2222-3333-4444-555555555555",
      "tenant_id": "550e8400-e29b-41d4-a716-446655440000",
      "actor_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "action": "note.created",
      "resource_type": "note",
      "resource_id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
      "metadata": {},
      "created_at": "2026-03-28T10:00:00.000Z"
    }
  ],
  "next_cursor": null
}
```

### Pilot — Notes (Noterelay)

First product slice: **Notes** stored in Node/Postgres (`notes` table). Every row has **`tenant_id`**; all queries are scoped; invalid `X-Tenant-Id` or non-membership → **403** `TENANT_MISMATCH` (§3). Missing tenant context when required → **403** `FORBIDDEN`. Wrong or unknown note id for the resolved tenant → **404** `NOT_FOUND` (message is typically `"Note not found"`).

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/notes?limit=50` | List notes for **active** tenant (newest first; `limit` 1–100, default 50) |
| POST | `/api/v1/notes` | Create note |
| GET | `/api/v1/notes/:id` | Get one note |
| PATCH | `/api/v1/notes/:id` | Update `title` and/or `body` (JSON object; omitted keys unchanged; **`{}` is a no-op** that returns the current row) |
| DELETE | `/api/v1/notes/:id` | Delete note |

The same methods are registered at **`/api/notes`** (no `v1`) as an **alias** — same auth, tenancy, and behavior (e.g. for hosts that expect `/api/notes`).

**Example: POST `/api/v1/notes`**

```json
{
  "title": "Standup",
  "body": "Ship notes API"
}
```

**Example: GET `/api/v1/notes`**

```json
{
  "items": [
    {
      "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
      "tenant_id": "550e8400-e29b-41d4-a716-446655440000",
      "title": "Standup",
      "body": "Ship notes API",
      "created_at": "2026-03-28T10:00:00.000Z",
      "updated_at": "2026-03-28T10:00:00.000Z"
    }
  ]
}
```

Mutations emit audit events: `note.created`, `note.updated`, `note.deleted`. Bulk **CSV** export of notes (and audit) for a tenant is via **`GET /api/v1/tenants/:tenantId/export`** (admin-only ZIP); see **Tenants (admin)** above.

**Noterelay (pilot app):** local dev uses Vite **`/api` → `http://127.0.0.1:8080`** so the session cookie stays same-origin; optional **`VITE_PLATFORM_API_URL`** overrides for a direct platform origin. The app ships a **Driftforge cloud (pilot)** panel: login, active tenant, list/create notes via this contract.

*App-specific resources (e.g. projects, documents) are added under `/api/v1/...` per product with the same error and tenancy rules.*

---

## 8. B2B risk register & operational bar

### Core risks

| Risk | Mitigation direction |
|------|----------------------|
| **Secrets in browser** | Server-only secret storage; session or short-lived tokens; public env for non-sensitive config only. |
| **Missing tenant isolation** | Mandatory `tenant_id` on rows; data-layer injection; tests that prove cross-tenant access fails. |
| **Backups / RPO-RTO** | Automated backups; **tested restore**; encryption at rest; documented RPO/RTO targets when you sell B2B. |
| **Monitoring** | Structured logs (§4) + metrics + alerts on 5xx, latency, auth failures; synthetic checks on `/api/v1/health/ready`. |

### Reliability & hardening (checklist)

- **CI/CD:** build/test on merge; deploy from known artifacts.
- **Validation & rate limits** on auth and public-facing routes.
- **Dependency audits** (supply chain) on a recurring schedule.

### Corporate / legal surface (when real buyers appear)

- **Admin export or API access** if the UI is down — capability and limits documented honestly.
- **Terms, DPA, SLA** must **match** actual retention, subprocessors, uptime, and security practices.

---

## 9. Changelog

| Version | Date | Notes |
|---------|------|-------|
| v0.1 | 2026-03-28 | Initial draft; cloud, IdP, and first migrated app TBD. |
| v0.1.1 | 2026-03-28 | Document `POST /api/v1/auth/active-tenant` for browser session tenant switching. |
| v0.2 | 2026-03-28 | Boss/planner “start here”: layout, agents, build order, env var rules, ops/legal bar. |
| v0.3 | 2026-03-28 | Documented 401 (`UNAUTHENTICATED`) and 403 (`TENANT_MISMATCH`) error JSON; Supabase scaffold under `platform/supabase/migrations/`. |
| v0.3.1 | 2026-03-28 | Planner coordination: CONTRACTS wins; one pilot API slice + one pilot app; spec pass before merge/handoff. |
| v0.3.2 | 2026-03-28 | Platform Node: env table aligned; tenant context errors use `TENANT_MISMATCH` (§3); readiness DB failure uses `SERVICE_UNAVAILABLE` (503). |
| v0.3.3 | 2026-03-28 | Prime directive block (v0.3): two DB tracks, ownership, build order, spec pass; §3 generic error example neutral; 403 table clarifies `TENANT_MISMATCH` for tenant scope; §8 monitoring path `/api/v1/health/ready`. |
| v0.4.0 | 2026-03-28 | Pilot lock-in: **noterelay** + **`/api/v1/notes`**; §7 login request/response; shared tenant resolution for tenant-scoped routes; migration `002_notes.sql`. |
| v0.4.1 | 2026-03-29 | Noterelay: pilot UI + `platformApi` + Vite `/api` proxy; §7 Noterelay dev note; `.env.example` hygiene. |
| v0.4.2 | 2026-03-29 | Spec pass: §1 Bearer not implemented (cookie only); §3 rate-limit (429) envelope; §6 `DATABASE_URL` wording; §7 health/ready success + UUID examples for `/auth/me` and audit; notes PATCH `{}` no-op; remove unused `TENANT_FORBIDDEN` type in code. |
| v0.4.3 | 2026-03-29 | §6: clarify **no `VITE_*` for privileged ops**; document optional bundled **`VITE_GROQ_API_KEY`** / **`VITE_ANTHROPIC_API_KEY`** (optional, not for auth/tenant API). |
| v0.4.4 | 2026-03-29 | Ops scaffolding (non-API): root `docker-compose.yml` (Postgres), `platform/Dockerfile` + `db:migrate:prod`, `.github/workflows/platform-ci.yml`, expanded `platform/README.md` deploy checklist. |
| v0.4.5 | 2026-03-30 | **Cloud DB:** platform **`DATABASE_URL`** on **Supabase Pro** (AWS-1 **pooler**); §6 subsection + `platform/.env.example` placeholder; checklist updated. |
| v0.4.6 | 2026-03-30 | **Data export:** `GET /api/v1/tenants/:tenantId/export` — admin-only ZIP (`notes.csv`, `audit_events.csv`); audit `tenant.export`; `userIsTenantAdmin` + `lib/csv.ts`; dependency `archiver`. |
| v0.4.7 | 2026-03-30 | **Enterprise core:** migration `004_enterprise_core.sql` — `users.role`, `audit_logs`, `organization_settings`; `/auth/me` includes `user.role` + `user.created_at`; `AuditService.logAction`, `isAdmin` preHandler, `promote-user` script. |
| v0.4.8 | 2026-03-30 | **`Tenant` / `tenantSchema`**, **`users.slug`** & **`tenants.slug`** (migration `005_user_tenant_slug.sql`); `/auth/me` + `/tenants` expose slug + membership role; `isAdmin` uses strict `role === 'admin' \| 'owner'`; `AuditService` documents `organization_id` → `tenants.id`. |
| v0.4.9 | 2026-03-30 | **Render:** root `render.yaml` (`rootDir: platform`); listen **`PORT` / `PLATFORM_PORT` / 3000**, host **`0.0.0.0`**; **`GET /health`**; optional **`SUPABASE_KEY`** in env + §6; rate-limit bypass for **`/health`**. |
| v0.4.10 | 2026-03-30 | Notes: alias routes **`/api/notes`** (same as **`/api/v1/notes`**) for production clients / health checks expecting the shorter path. |
| v0.4.11 | 2026-03-28 | **DigitalOcean App Platform:** §6 **`PLATFORM_PREPEND_API_PREFIX`** (Fastify URL rewrite when ingress strips **`/api`**); §6 **`VITE_PLATFORM_API_URL`** / same-origin NoteRelay behavior; **`platform/.env.example`** CORS sample for **`*.ondigitalocean.app`**. |
