import type { Pool } from "pg";
import type { UUID } from "../types/supabase.manual.js";

export type LogActionParams = {
  /**
   * `audit_logs.organization_id` — must be the UUID of a row in **`tenants`**
   * (same id as your Supabase organization / tenant).
   */
  organizationId: UUID;
  userId: UUID | null;
  action: string;
  metadata?: Record<string, unknown>;
};

/**
 * Inserts into **`audit_logs`** using columns **`organization_id`**, **`user_id`**, **`action`**, **`metadata`**.
 * `organization_id` references **`tenants.id`** in the database.
 *
 * Distinct from `audit_events` / `writeAuditEvent` (product audit).
 */
export async function logAction(pool: Pool, params: LogActionParams): Promise<void> {
  await pool.query(
    `INSERT INTO audit_logs (organization_id, user_id, action, metadata)
     VALUES ($1::uuid, $2::uuid, $3, $4::jsonb)`,
    [
      params.organizationId,
      params.userId,
      params.action,
      JSON.stringify(params.metadata ?? {}),
    ],
  );
}
