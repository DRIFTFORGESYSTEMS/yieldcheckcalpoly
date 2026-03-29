import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { sendError } from "../lib/errors.js";
import { resolveTenantForRequest } from "../lib/tenantRequest.js";

const querySchema = z.object({
  page_size: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).max(512).optional(),
});

function decodeCursor(raw: string): { createdAt: string; id: string } | null {
  try {
    const json = Buffer.from(raw, "base64url").toString("utf8");
    const o = JSON.parse(json) as { created_at?: string; id?: string };
    if (typeof o.created_at === "string" && typeof o.id === "string") {
      return { createdAt: o.created_at, id: o.id };
    }
    return null;
  } catch {
    return null;
  }
}

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(
    JSON.stringify({ created_at: createdAt.toISOString(), id }),
    "utf8",
  ).toString("base64url");
}

export async function registerAuditRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/v1/audit/events", async (request, reply) => {
    const rid = request.platformContext.requestId;
    const tenantId = await resolveTenantForRequest(app, request, reply);
    if (!tenantId) return;

    const parsed = querySchema.safeParse(request.query);
    if (!parsed.success) {
      sendError(
        reply,
        400,
        "VALIDATION_ERROR",
        "One or more query parameters are invalid.",
        rid,
        parsed.error.issues.map((e) => ({
          field: e.path.join(".") || "query",
          issue: e.message,
        })),
      );
      return;
    }

    const pool = app.pg;
    const { page_size, cursor } = parsed.data;
    let cursorTuple: { createdAt: string; id: string } | null = null;
    if (cursor) {
      cursorTuple = decodeCursor(cursor);
      if (!cursorTuple) {
        sendError(reply, 400, "BAD_REQUEST", "Invalid cursor", rid);
        return;
      }
    }

    const args: unknown[] = [tenantId];
    let where = `WHERE tenant_id = $1::uuid`;
    if (cursorTuple) {
      args.push(cursorTuple.createdAt, cursorTuple.id);
      where += ` AND (created_at, id) < ($2::timestamptz, $3::uuid)`;
    }
    args.push(page_size + 1);
    const limitParam = `$${args.length}`;

    const r = await pool.query(
      `SELECT id, tenant_id, actor_id, action, resource_type, resource_id, metadata, created_at
       FROM audit_events
       ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT ${limitParam}`,
      args,
    );

    const rows = r.rows as Array<{
      id: string;
      tenant_id: string;
      actor_id: string | null;
      action: string;
      resource_type: string | null;
      resource_id: string | null;
      metadata: unknown;
      created_at: Date;
    }>;

    const hasMore = rows.length > page_size;
    const slice = hasMore ? rows.slice(0, page_size) : rows;
    const last = slice[slice.length - 1];
    const next_cursor =
      hasMore && last ? encodeCursor(last.created_at, last.id) : null;

    return {
      items: slice.map((ev) => ({
        id: ev.id,
        tenant_id: ev.tenant_id,
        actor_id: ev.actor_id,
        action: ev.action,
        resource_type: ev.resource_type,
        resource_id: ev.resource_id,
        metadata: ev.metadata ?? {},
        created_at: ev.created_at.toISOString(),
      })),
      next_cursor,
    };
  });
}
