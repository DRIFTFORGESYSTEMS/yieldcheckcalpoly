import { z } from "zod";

export const platformUserRoleSchema = z.enum(["user", "admin", "owner"]);

export const backupFrequencySchema = z.enum(["off", "daily", "weekly", "monthly"]);

/** Matches `organization_settings` columns (`organization_id` → `tenants.id`). */
export const tenantSettingsSchema = z.object({
  organization_id: z.string().uuid(),
  backup_email: z.string().email().nullable(),
  backup_frequency: backupFrequencySchema,
  updated_at: z.string(),
});

/** Matches `tenants` + optional membership `role` and loaded settings. */
export const tenantSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string().nullable(),
  created_at: z.string(),
  role: z.string().optional(),
  settings: tenantSettingsSchema.nullish(),
});

export const userSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: platformUserRoleSchema,
  slug: z.string().nullable(),
  organization_id: z.string().uuid().nullable(),
  created_at: z.string(),
});

export const auditLogSchema = z.object({
  id: z.string().uuid(),
  organization_id: z.string().uuid(),
  user_id: z.string().uuid().nullable(),
  action: z.string().min(1),
  metadata: z.record(z.string(), z.unknown()),
  created_at: z.string(),
});

/** @deprecated Use `tenantSettingsSchema`. */
export const organizationSettingsSchema = tenantSettingsSchema;

/** @deprecated Use `tenantSchema`. */
export const organizationSchema = tenantSchema;
