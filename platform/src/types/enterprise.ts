/** Platform-level role on `users.role` (distinct from `tenant_memberships.role`). */
export type PlatformUserRole = "user" | "admin" | "owner";

export interface User {
  id: string;
  email: string;
  role: PlatformUserRole;
  created_at: string;
}

export interface Organization {
  id: string;
  name: string;
  created_at: string;
  /** From `organization_settings` when loaded (same id as organization / tenant). */
  settings?: OrganizationSettings | null;
}

export interface OrganizationSettings {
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
