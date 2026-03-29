Shared API, auth, database, multi-tenant rules live here.

## Node platform API (this folder)

**Prerequisites:** Node 20+, PostgreSQL.

1. Copy `.env.example` to `.env` and set at least `DATABASE_URL` and `SESSION_SECRET` (32+ characters).
2. `npm install`
3. `npm run db:migrate` (applies `001_initial.sql`, `002_notes.sql`, … in order)
4. Optionally `npm run db:seed` (requires `PLATFORM_BOOTSTRAP_EMAIL` + `PLATFORM_BOOTSTRAP_PASSWORD` in `.env`).
5. `npm run dev` — listens on `PLATFORM_PORT` (default 8080).

**Production:** `npm run build` then `npm start`.

**Supabase:** SQL under `supabase/migrations/` is a separate Postgres track (partner vault RLS); review `docs/CONTRACTS.md` §6. It does not replace the Node API migrations in `src/db/migrations/`.
