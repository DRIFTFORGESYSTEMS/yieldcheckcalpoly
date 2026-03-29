import type { Pool } from "pg";

export async function writeAuditEvent(
  pool: Pool,
  params: {
    tenantId: string | null;
    actorId: string | null;
    action: string;
    resourceType?: string | null;
    resourceId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await pool.query(
    `INSERT INTO audit_events (tenant_id, actor_id, action, resource_type, resource_id, metadata)
     VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::jsonb)`,
    [
      params.tenantId,
      params.actorId,
      params.action,
      params.resourceType ?? null,
      params.resourceId ?? null,
      JSON.stringify(params.metadata ?? {}),
    ],
  );
}
