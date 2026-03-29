import type { Pool } from "pg";

export async function userHasTenantAccess(
  pool: Pool,
  userId: string,
  tenantId: string,
): Promise<boolean> {
  const r = await pool.query(
    `SELECT 1 FROM tenant_memberships WHERE user_id = $1::uuid AND tenant_id = $2::uuid`,
    [userId, tenantId],
  );
  return (r.rowCount ?? 0) > 0;
}

export async function userIsTenantAdmin(
  pool: Pool,
  userId: string,
  tenantId: string,
): Promise<boolean> {
  const r = await pool.query(
    `SELECT 1 FROM tenant_memberships
     WHERE user_id = $1::uuid AND tenant_id = $2::uuid AND role = 'admin'`,
    [userId, tenantId],
  );
  return (r.rowCount ?? 0) > 0;
}

/** Resolves tenant from header (if present) or session; always verifies membership. */
export async function resolveActiveTenant(
  pool: Pool,
  userId: string,
  headerTenantId: string | undefined,
  sessionTenantId: string | null | undefined,
): Promise<{ tenantId: string } | { missing: true } | { forbidden: true }> {
  if (headerTenantId) {
    const ok = await userHasTenantAccess(pool, userId, headerTenantId);
    return ok ? { tenantId: headerTenantId } : { forbidden: true };
  }

  if (sessionTenantId) {
    const ok = await userHasTenantAccess(pool, userId, sessionTenantId);
    if (ok) return { tenantId: sessionTenantId };
  }

  const fallback = await pool.query(
    `SELECT tenant_id FROM tenant_memberships WHERE user_id = $1::uuid ORDER BY created_at ASC LIMIT 1`,
    [userId],
  );
  const row = fallback.rows[0] as { tenant_id: string } | undefined;
  if (row) return { tenantId: row.tenant_id };
  return { missing: true };
}
