# Partner Command Center (static)

`index.html` + `index.js` (entry log) + `partner.css` + `partner.js` — the live app. `/` serves `index.html`. Legacy `partner.html` redirects to `/`. `scripts/split-partner.mjs` only runs if you restore a monolithic HTML file with inline `<style>` blocks.

## Vault (purple UI)

Ledger, Rolodex, logic briefs, scratch notes, and related tools **only** use `localStorage` (`pp_vault_*`, `pp_ledger_v1`, `pp_logic_briefs`). They are **not** sent to Supabase, the theme API, or DRIFTFORGE. The section is marked `data-vault-local-only="true"` for documentation and testing.

## Supabase (auth & intake)

1. Create a project and enable **Row Level Security** on every table exposed to the anon key.
2. Add the browser client before `partner.js`, for example:

```html
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script src="partner-runtime.js"></script>
<script src="partner.js" defer></script>
```

3. Copy `partner-runtime.example.js` → `partner-runtime.js` (gitignored) or set `data-supabase-url`, `data-supabase-anon-key`, and optionally `data-enable-supabase-intake="true"` on `<body>`.

4. Example handoff table (adjust names/columns to match your app):

```sql
create table if not exists public.partner_intake_handoffs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  attested_at timestamptz,
  payload_json jsonb not null
);
```

Add policies so partners can only insert/read their own rows (e.g. `auth.uid()`), then set `data-enable-supabase-intake="true"`.

## DigitalOcean

- **App Platform (static site):** set the site root to `apps/partner` (or copy these three assets into your build output). Configure environment-specific `data-partner-api-base` / Supabase attributes in the HTML template or inject `partner-runtime.js` from a build step.
- **Spaces + CDN or Droplet + Nginx:** serve `index.html` as the default document together with `index.js`, `partner.css`, and `partner.js` under the same path prefix.

Theme endpoint: see `docs/CONTRACTS.md` (`GET /api/v1/partner-portal/theme`).
