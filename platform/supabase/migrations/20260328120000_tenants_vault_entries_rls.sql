-- DRIFTFORGE platform — Supabase migration
-- Review alongside docs/CONTRACTS.md. "DRIFTFORGE Company Bible" / Data Sovereignty Pledge:
-- partner vault data must not be read via the Supabase service_role key in product paths.
--
-- JWT requirement: end-user tokens MUST expose partner id for RLS, e.g.
--   auth.jwt()->'app_metadata'->>'partner_id'  (preferred)
--   or auth.jwt()->'user_metadata'->>'partner_id'
-- Set via Supabase Auth hooks / admin API when provisioning partners.

--------------------------------------------------------------------------------
-- Tables
--------------------------------------------------------------------------------

CREATE TABLE public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  partner_id uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_tenants_partner_id ON public.tenants (partner_id);

CREATE TABLE public.vault_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  partner_id uuid NOT NULL,
  label text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT vault_entries_partner_fk FOREIGN KEY (partner_id) REFERENCES public.tenants (partner_id) ON DELETE CASCADE
);

CREATE INDEX idx_vault_entries_tenant ON public.vault_entries (tenant_id);
CREATE INDEX idx_vault_entries_partner ON public.vault_entries (partner_id);

--------------------------------------------------------------------------------
-- Keep partner_id aligned with tenant row (defense in depth beyond RLS)
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.vault_entries_sync_partner_from_tenant()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path = public
  AS $$
BEGIN
  SELECT
    t.partner_id INTO STRICT NEW.partner_id
  FROM
    public.tenants t
  WHERE
    t.id = NEW.tenant_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_vault_entries_sync_partner
  BEFORE INSERT OR UPDATE OF tenant_id ON public.vault_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.vault_entries_sync_partner_from_tenant();

--------------------------------------------------------------------------------
-- RLS helper: partner id from JWT (invoker — not SECURITY DEFINER)
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_partner_id()
  RETURNS uuid
  LANGUAGE sql
  STABLE
  SECURITY INVOKER
  SET search_path = public
  AS $$
  SELECT
    COALESCE(
      NULLIF((auth.jwt()->'app_metadata'->>'partner_id'), '')::uuid,
      NULLIF((auth.jwt()->'user_metadata'->>'partner_id'), '')::uuid);
$$;

GRANT EXECUTE ON FUNCTION public.current_partner_id() TO authenticated;

--------------------------------------------------------------------------------
-- Row Level Security
-- Policies are TO authenticated only. The Supabase service_role retains BYPASSRLS
-- at the Postgres role level; privilege REVOKE below denies table access even when
-- bypassing RLS, operationalizing the Data Sovereignty Pledge for this table.
--------------------------------------------------------------------------------

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vault_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenants_select_own_partner ON public.tenants
  FOR SELECT TO authenticated
  USING (
    partner_id = public.current_partner_id()
    AND public.current_partner_id() IS NOT NULL);

CREATE POLICY vault_entries_select_own_partner ON public.vault_entries
  FOR SELECT TO authenticated
  USING (
    partner_id = public.current_partner_id()
    AND public.current_partner_id() IS NOT NULL);

--------------------------------------------------------------------------------
-- Grants: partner paths use authenticated + user JWT — not service_role
--------------------------------------------------------------------------------

REVOKE ALL ON public.tenants FROM PUBLIC;
REVOKE ALL ON public.vault_entries FROM PUBLIC;

GRANT SELECT ON public.tenants TO authenticated;
GRANT SELECT ON public.vault_entries TO authenticated;

-- Data Sovereignty Pledge: no service_role access to partner vault rows.
REVOKE ALL ON public.tenants FROM service_role;
REVOKE ALL ON public.vault_entries FROM service_role;