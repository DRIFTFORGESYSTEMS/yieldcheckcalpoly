import { z } from "zod";

export const platformUserRoleSchema = z.enum(["user", "admin", "owner"]);

export const backupFrequencySchema = z.enum(["off", "daily", "weekly", "monthly"]);

export const organizationSettingsSchema = z.object({
  organization_id: z.string().uuid(),
  backup_email: z.string().email().nullable(),
  backup_frequency: backupFrequencySchema,
  updated_at: z.string(),
});

export const organizationSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  created_at: z.string(),
  settings: organizationSettingsSchema.nullish(),
});

export const userSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: platformUserRoleSchema,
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
