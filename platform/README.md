Shared API, auth, database, multi-tenant rules live here.

## Node platform API (this folder)

**Prerequisites:** Node 20+, PostgreSQL.

### Local dev

1. Copy `.env.example` to `.env` and set at least `DATABASE_URL` and `SESSION_SECRET` (32+ characters).
2. `npm install`
3. `npm run db:migrate` (applies `001_initial.sql`, `002_notes.sql`, … in order)
4. Optionally `npm run db:seed` (requires `PLATFORM_BOOTSTRAP_EMAIL` + `PLATFORM_BOOTSTRAP_PASSWORD` in `.env`).
5. `npm run dev` — listens on `PLATFORM_PORT` (default 8080).

**Docker Postgres (repo root):** from monorepo root, `docker compose up -d`, then point `DATABASE_URL` at `postgresql://postgres:postgres@localhost:5432/driftforge_platform`.

### Production deploy (checklist)

1. **Build:** `npm run build`
2. **Migrate** (before or as part of release, with `DATABASE_URL` set): `npm run db:migrate:prod`
3. **Run:** `npm start` (or container below)
4. **Env:** `NODE_ENV=production`, strong `SESSION_SECRET` from a secret manager, real `DATABASE_URL`
5. **Browser apps:** set `PLATFORM_CORS_ORIGIN` and/or `PLATFORM_PUBLIC_ORIGIN` to exact `https://` origins (comma-separated). See `docs/CONTRACTS.md` §6.
6. **TLS:** terminate HTTPS at your load balancer or reverse proxy; cookies use `secure` in production.
7. **DigitalOcean App Platform (path prefix):** if the Web Service receives URLs **without** the public `/api` segment (ingress strips it), set **`PLATFORM_PREPEND_API_PREFIX=1`** on the service. If the full path `/api/v1/...` reaches the process, leave it unset.

### Container

From monorepo root:

```bash
docker build -t driftforge-platform -f platform/Dockerfile platform
```

Run with env vars injected at runtime (`DATABASE_URL`, `SESSION_SECRET`, optional CORS). Migrations: run `db:migrate:prod` as a release step against the same DB (job/init container), not only at image build time.

**Supabase:** SQL under `supabase/migrations/` is a separate Postgres track (partner vault RLS); see `docs/CONTRACTS.md` §6. It does not replace Node migrations in `src/db/migrations/`.

### What you must do outside this repo

- Choose **hosted Postgres** (backups, restore drill).
- **Host** the API (VM, Fly, Railway, DigitalOcean, k8s, etc.) and **each app**. For **separate** static origins, set **`VITE_PLATFORM_API_URL`** on app builds to the **platform host origin** (no `/api` suffix). When the app and API share one **DigitalOcean** app URL, omit **`VITE_PLATFORM_API_URL`** — NoteRelay uses **`window.location.origin + "/api"`**.
- **Monitoring** on `GET /api/v1/health/ready`.
- **LLM keys:** move **Groq / Anthropic** calls behind platform routes before B2B prod (apps today may still use `VITE_*` for dev — see `docs/PLATFORM_GO_LIVE_CHECKLIST.csv`).
