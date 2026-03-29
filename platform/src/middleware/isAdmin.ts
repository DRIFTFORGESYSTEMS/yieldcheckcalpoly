import type { FastifyReply, FastifyRequest } from "fastify";
import { sendError, UNAUTHENTICATED_MESSAGE } from "../lib/errors.js";

const PLATFORM_ADMIN_ROLES = new Set<string>(["admin", "owner"]);

/**
 * Route `preHandler`: requires session + `users.role` in `admin` | `owner`.
 * Attach with `{ preHandler: isAdmin }` on routes that need platform-level admin.
 */
export async function isAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const rid = request.platformContext.requestId;
  const uid = request.session.userId;
  if (!uid) {
    sendError(reply, 401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE, rid);
    return;
  }

  const pool = request.server.pg;
  const r = await pool.query(`SELECT role FROM users WHERE id = $1::uuid`, [uid]);
  const row = r.rows[0] as { role: string } | undefined;
  if (!row || !PLATFORM_ADMIN_ROLES.has(row.role)) {
    sendError(reply, 403, "FORBIDDEN", "Platform admin or owner role required.", rid);
    return;
  }
}
