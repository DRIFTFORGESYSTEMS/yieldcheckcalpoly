/** Platform-level role on `users.role` (distinct from `tenant_memberships.role`). */
export type PlatformUserRole = "user" | "admin" | "owner";

export interface User {
  id: string;
  email: string;
  role: PlatformUserRole;
  /** URL-safe handle; unique when non-null (`users.slug`). */
  slug: string | null;
  /** Primary org (`users.organization_id` → `tenants.id`). */
  organization_id: string | null;
  created_at: string;
}

/**
 * Tenant row (`tenants` table). The database still uses `organization_id` on `audit_logs` and
 * `organization_settings` as the FK column name pointing at `tenants.id`.
 */
export interface Tenant {
  id: string;
  name: string;
  slug: string | null;
  created_at: string;
  /**
   * When returned in a membership context (e.g. `/auth/me`), the caller’s role in this tenant
   * (`tenant_memberships.role`).
   */
  role?: string;
  settings?: TenantSettings | null;
}

/** Row in `organization_settings`; `organization_id` is `tenants.id` in the database. */
export interface TenantSettings {
  organization_id: string;
  backup_email: string | null;
  backup_frequency: "off" | "daily" | "weekly" | "monthly";
  updated_at: string;
}

export interface AuditLog {
  id: string;
  organization_id: string;
  user_id: string | null;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

/** @deprecated Use `Tenant`. */
export type Organization = Tenant;

/** @deprecated Use `TenantSettings`. */
export type OrganizationSettings = TenantSettings;
