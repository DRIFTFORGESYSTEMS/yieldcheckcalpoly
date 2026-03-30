-- Slug fields (aligned with Supabase manual updates). Nullable for existing rows; enforce uniqueness when set.

ALTER TABLE users ADD COLUMN IF NOT EXISTS slug TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_slug_lower ON users (lower(slug)) WHERE slug IS NOT NULL;

ALTER TABLE tenants ADD COLUMN IF NOT EXISTS slug TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_slug_lower ON tenants (lower(slug)) WHERE slug IS NOT NULL;
