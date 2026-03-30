import type { FastifyReply, FastifyRequest } from "fastify";
import { sendError, UNAUTHENTICATED_MESSAGE } from "../lib/errors.js";
import { isPlatformAdminRole } from "../types/supabase.manual.js";

/**
 * Route `preHandler`: session required; **`users.role`** must be **`admin`** or **`owner`**
 * (comparison is case-insensitive for TEXT from Postgres).
 * Sets **`request.platformContext.organizationId`** from **`users.organization_id`** when present
 * (FK → **`tenants.id`**) for downstream calls such as **`logAction`**.
 */
export async function isAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const rid = request.platformContext.requestId;
  const uid = request.session.userId;
  if (!uid) {
    sendError(reply, 401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE, rid);
    return;
  }

  const pool = request.server.pg;
  const r = await pool.query(
    `SELECT role, organization_id FROM users WHERE id = $1::uuid`,
    [uid],
  );
  const row = r.rows[0] as { role: string; organization_id: string | null } | undefined;

  if (!row || !isPlatformAdminRole(row.role)) {
    sendError(reply, 403, "FORBIDDEN", "Platform admin or owner role required.", rid);
    return;
  }

  request.platformContext.organizationId = row.organization_id ?? null;
}
