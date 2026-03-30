import type { Pool } from "pg";

export type LogActionParams = {
  /** Same UUID as `tenants.id` — stored in the `audit_logs.organization_id` column. */
  organizationId: string;
  userId: string | null;
  action: string;
  metadata?: Record<string, unknown>;
};

/**
 * Writes to `audit_logs` using the **`organization_id`** column (FK → **`tenants.id`**).
 * Distinct from `audit_events` / `writeAuditEvent` used for product audit today.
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
