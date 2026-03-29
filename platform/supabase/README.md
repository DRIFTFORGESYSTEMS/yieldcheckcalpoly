# Supabase migrations (platform)

SQL in `migrations/` is intended for **Supabase CLI** (`supabase db push` / linked projects).

See **`docs/CONTRACTS.md`** (§6, **Prime directive**) for how this track relates to the Node API migrations under `platform/src/db/migrations/`.

- **Company Bible:** not stored in this repo; migration headers reference the **Data Sovereignty Pledge** (no `service_role` access to partner `vault_entries` / `tenants` in product paths).
- **Conflict:** `platform/src/db/migrations/001_initial.sql` targets plain Postgres with its own `tenants` shape. Do not apply **both** to the same database without reconciling schema — use **either** the self-hosted SQL chain **or** this Supabase chain for `tenants` / vault data.
- **JWT:** Row-level policies expect `partner_id` on the JWT (`app_metadata` or `user_metadata`). Provision via Auth hooks or the admin API.
