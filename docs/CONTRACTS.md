# API & platform contracts (v0.1 — draft)

**Single source of truth.** All work in `platform/` and `apps/*` MUST conform to this document. When behavior or URLs change, update this file in the same change (or immediately after).

**Pending decisions (planner input):** primary cloud/host (if any); first app to migrate off local-only / ad-hoc APIs.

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
- **Bearer (automation only):** `Authorization: Bearer <access_token>`.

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
    "code": "TENANT_FORBIDDEN",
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
| 401 | `UNAUTHENTICATED` |
| 403 | `FORBIDDEN`, `TENANT_FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT` |
| 429 | `RATE_LIMITED` |
| 500 | `INTERNAL_ERROR` |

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

---

## 6. v1 endpoint list (initial stub)

*Expand as platform is implemented. Example JSON is illustrative.*

### Health

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/health` | Liveness (no auth) |
| GET | `/api/v1/health/ready` | Readiness (DB, deps) |

**Example: GET `/api/v1/health`**

```json
{
  "status": "ok",
  "service": "platform"
}
```

### Auth / session (shape TBD with IdP)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/auth/login` | Establish session (or return redirect hint for OIDC) |
| POST | `/api/v1/auth/logout` | End session |
| GET | `/api/v1/auth/me` | Current principal + tenant memberships |

**Example: GET `/api/v1/auth/me`**

```json
{
  "user": {
    "id": "usr_01h...",
    "email": "user@example.com"
  },
  "tenants": [
    { "id": "ten_01h...", "name": "Acme Corp", "role": "admin" }
  ],
  "active_tenant_id": "ten_01h..."
}
```

### Tenants (admin)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/tenants` | List tenants for principal |
| POST | `/api/v1/tenants` | Create tenant (policy TBD) |

**Example: GET `/api/v1/tenants`**

```json
{
  "items": [
    { "id": "ten_01h...", "name": "Acme Corp", "created_at": "2026-03-01T12:00:00Z" }
  ]
}
```

### Audit (read)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/audit/events` | Paginated audit log for active tenant |

**Example: GET `/api/v1/audit/events?page_size=20`**

```json
{
  "items": [
    {
      "id": "aud_01h...",
      "tenant_id": "ten_01h...",
      "actor_id": "usr_01h...",
      "action": "resource.updated",
      "resource_type": "project",
      "resource_id": "prj_01h...",
      "metadata": {},
      "created_at": "2026-03-28T10:00:00Z"
    }
  ],
  "next_cursor": null
}
```

*App-specific resources (e.g. projects, documents) are added under `/api/v1/...` per product with the same error and tenancy rules.*

---

## 7. B2B risk register (planner — non-exhaustive)

| Risk | Mitigation direction |
|------|----------------------|
| **Secrets in browser** | No API keys or client secrets in frontends; use session cookies or short-lived tokens; env only for public config (e.g. analytics id if any). |
| **Missing tenant isolation** | Mandatory `tenant_id` on rows; middleware + data layer enforcement; integration tests that attempt cross-tenant access. |
| **Backups / RPO-RTO** | Managed DB PITR or automated snapshots; documented restore drill; encryption at rest. |
| **Monitoring** | Structured logs + metrics + alerting on 5xx, latency, auth failures; synthetic checks on `/health/ready`. |

---

## 8. Changelog

| Version | Date | Notes |
|---------|------|-------|
| v0.1 | 2026-03-28 | Initial draft; cloud, IdP, and first migrated app TBD. |
