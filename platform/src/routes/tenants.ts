import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { writeAuditEvent } from "../lib/audit.js";
import { sendError, UNAUTHENTICATED_MESSAGE } from "../lib/errors.js";

const tenantSlug = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

const createTenantBody = z.object({
  name: z.string().trim().min(1).max(200),
  slug: tenantSlug.optional(),
});

export async function registerTenantRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/v1/tenants", async (request, reply) => {
    const rid = request.platformContext.requestId;
    const uid = request.session.userId;
    if (!uid) {
      sendError(reply, 401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE, rid);
      return;
    }

    request.platformContext.userId = uid;

    const pool = app.pg;
    const r = await pool.query(
      `SELECT t.id, t.name, t.slug, t.created_at, tm.role
       FROM tenant_memberships tm
       JOIN tenants t ON t.id = tm.tenant_id
       WHERE tm.user_id = $1::uuid
       ORDER BY t.created_at ASC`,
      [uid],
    );

    const items = r.rows as Array<{
      id: string;
      name: string;
      slug: string | null;
      created_at: Date;
      role: string;
    }>;
    return {
      items: items.map((t) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
        role: t.role,
        created_at: t.created_at.toISOString(),
      })),
    };
  });

  app.post("/api/v1/tenants", async (request, reply) => {
    const rid = request.platformContext.requestId;
    const uid = request.session.userId;
    if (!uid) {
      sendError(reply, 401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE, rid);
      return;
    }

    const parsed = createTenantBody.safeParse(request.body);
    if (!parsed.success) {
      sendError(
        reply,
        400,
        "VALIDATION_ERROR",
        "One or more fields are invalid.",
        rid,
        parsed.error.issues.map((e) => ({
          field: e.path.join(".") || "body",
          issue: e.message,
        })),
      );
      return;
    }

    const pool = app.pg;
    const client = await pool.connect();
    let tenantId: string;
    try {
      await client.query("BEGIN");
      const t = await client.query(
        `INSERT INTO tenants (name, slug) VALUES ($1, $2) RETURNING id, name, slug, created_at`,
        [parsed.data.name, parsed.data.slug ?? null],
      );
      const row = t.rows[0] as {
        id: string;
        name: string;
        slug: string | null;
        created_at: Date;
      };
      tenantId = row.id;
      await client.query(
        `INSERT INTO tenant_memberships (tenant_id, user_id, role) VALUES ($1::uuid, $2::uuid, 'admin')`,
        [tenantId, uid],
      );
      await client.query("COMMIT");

      request.session.activeTenantId = tenantId;
      request.platformContext.userId = uid;
      request.platformContext.tenantId = tenantId;

      await writeAuditEvent(pool, {
        tenantId,
        actorId: uid,
        action: "tenant.created",
        resourceType: "tenant",
        resourceId: tenantId,
        metadata: { name: row.name, slug: row.slug },
      });

      reply.code(201);
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        created_at: row.created_at.toISOString(),
      };
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  });
}
