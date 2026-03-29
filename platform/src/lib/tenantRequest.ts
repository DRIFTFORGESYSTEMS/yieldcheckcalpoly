import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { sendError, UNAUTHENTICATED_MESSAGE } from "./errors.js";
import { resolveActiveTenant } from "./tenant.js";

/**
 * Resolves tenant from session + optional X-Tenant-Id; verifies membership.
 * On failure, sends §3 JSON and returns null. On success, sets platformContext and may refresh session active tenant.
 */
export async function resolveTenantForRequest(
  app: FastifyInstance,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<string | null> {
  const rid = request.platformContext.requestId;
  const uid = request.session.userId;
  if (!uid) {
    sendError(reply, 401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE, rid);
    return null;
  }
  request.platformContext.userId = uid;

  const raw = request.headers["x-tenant-id"];
  const headerVal = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = headerVal?.trim();
  let headerStr: string | undefined;
  if (trimmed) {
    const u = z.string().uuid().safeParse(trimmed);
    if (!u.success) {
      sendError(reply, 400, "VALIDATION_ERROR", "X-Tenant-Id must be a valid UUID", rid, [
        { field: "x-tenant-id", issue: "invalid_format" },
      ]);
      return null;
    }
    headerStr = u.data;
  }

  const pool = app.pg;
  const resolved = await resolveActiveTenant(pool, uid, headerStr, request.session.activeTenantId);

  if ("forbidden" in resolved) {
    sendError(
      reply,
      403,
      "TENANT_MISMATCH",
      "You do not have access to this tenant or partner scope.",
      rid,
    );
    return null;
  }
  if ("missing" in resolved) {
    sendError(reply, 403, "FORBIDDEN", "No tenant context available", rid);
    return null;
  }

  const { tenantId } = resolved;
  request.platformContext.tenantId = tenantId;
  if (!headerStr) {
    request.session.activeTenantId = tenantId;
  }
  return tenantId;
}
