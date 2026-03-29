-- Enterprise core: platform user roles, org-scoped audit_logs, organization_settings.
-- organization_id references tenants(id) — tenants are the canonical "organization" row in this codebase.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users
  ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'admin', 'owner'));

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  user_id UUID REFERENCES users (id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_org_created ON audit_logs (organization_id, created_at DESC);
CREATE INDEX idx_audit_logs_user_created ON audit_logs (user_id, created_at DESC);

CREATE TABLE organization_settings (
  organization_id UUID PRIMARY KEY REFERENCES tenants (id) ON DELETE CASCADE,
  backup_email TEXT,
  backup_frequency TEXT NOT NULL DEFAULT 'weekly',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT organization_settings_backup_frequency_check CHECK (
    backup_frequency IN ('off', 'daily', 'weekly', 'monthly')
  )
);
