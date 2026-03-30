import type { FastifyInstance } from "fastify";
import argon2 from "argon2";
import { z } from "zod";
import { writeAuditEvent } from "../lib/audit.js";
import { sendError, UNAUTHENTICATED_MESSAGE } from "../lib/errors.js";
import { userHasTenantAccess } from "../lib/tenant.js";

const loginBody = z.object({
  email: z.string().email().max(320),
  password: z.string().min(1).max(1024),
  tenant_id: z.string().uuid().optional(),
});

const activeTenantBody = z.object({
  tenant_id: z.string().uuid(),
});

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/api/v1/auth/login",
    {
      config: {
        rateLimit: {
          max: 20,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request, reply) => {
    const rid = request.platformContext.requestId;
    const parsed = loginBody.safeParse(request.body);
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

    const { email, password, tenant_id } = parsed.data;
    const pool = app.pg;
    const userRes = await pool.query(
      `SELECT id, email, password_hash FROM users WHERE lower(email) = lower($1)`,
      [email],
    );
    const user = userRes.rows[0] as
      | { id: string; email: string; password_hash: string }
      | undefined;

    if (!user) {
      sendError(reply, 401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE, rid);
      return;
    }

    const valid = await argon2.verify(user.password_hash, password);
    if (!valid) {
      sendError(reply, 401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE, rid);
      return;
    }

    let activeTenantId: string | null = null;
    if (tenant_id) {
      const ok = await userHasTenantAccess(pool, user.id, tenant_id);
      if (!ok) {
        sendError(
          reply,
          403,
          "TENANT_MISMATCH",
          "You do not have access to this tenant or partner scope.",
          rid,
        );
        return;
      }
      activeTenantId = tenant_id;
    } else {
      const m = await pool.query(
        `SELECT tenant_id FROM tenant_memberships WHERE user_id = $1::uuid ORDER BY created_at ASC LIMIT 1`,
        [user.id],
      );
      const row = m.rows[0] as { tenant_id: string } | undefined;
      activeTenantId = row?.tenant_id ?? null;
    }

    request.session.userId = user.id;
    request.session.activeTenantId = activeTenantId;

    await writeAuditEvent(pool, {
      tenantId: activeTenantId,
      actorId: user.id,
      action: "auth.login",
      resourceType: "session",
      resourceId: null,
      metadata: {},
    });

    reply.code(204);
    return;
  },
  );

  app.post("/api/v1/auth/logout", async (request, reply) => {
    const rid = request.platformContext.requestId;
    const pool = app.pg;
    const uid = request.session.userId ?? null;
    const tid = request.session.activeTenantId ?? null;
    if (uid) {
      await writeAuditEvent(pool, {
        tenantId: tid,
        actorId: uid,
        action: "auth.logout",
        resourceType: "session",
        resourceId: null,
        metadata: {},
      });
    }
    await request.session.destroy();
    reply.code(204);
    return;
  });

  app.post(
    "/api/v1/auth/active-tenant",
    {
      config: {
        rateLimit: {
          max: 60,
          timeWindow: "1 minute",
        },
      },
    },
    async (request, reply) => {
      const rid = request.platformContext.requestId;
      const uid = request.session.userId;
      if (!uid) {
        sendError(reply, 401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE, rid);
        return;
      }

      const parsed = activeTenantBody.safeParse(request.body);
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
      const newTenantId = parsed.data.tenant_id;
      const ok = await userHasTenantAccess(pool, uid, newTenantId);
      if (!ok) {
        sendError(
          reply,
          403,
          "TENANT_MISMATCH",
          "You do not have access to this tenant or partner scope.",
          rid,
        );
        return;
      }

      request.session.activeTenantId = newTenantId;
      request.platformContext.userId = uid;
      request.platformContext.tenantId = newTenantId;

      await writeAuditEvent(pool, {
        tenantId: newTenantId,
        actorId: uid,
        action: "auth.active_tenant",
        resourceType: "session",
        resourceId: null,
        metadata: { tenant_id: newTenantId },
      });

      reply.code(204);
      return;
    },
  );

  app.get("/api/v1/auth/me", async (request, reply) => {
    const rid = request.platformContext.requestId;
    const uid = request.session.userId;
    if (!uid) {
      sendError(reply, 401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE, rid);
      return;
    }

    const pool = app.pg;
    const userRes = await pool.query(
      `SELECT id, email, role, slug, organization_id, created_at FROM users WHERE id = $1::uuid`,
      [uid],
    );
    const user = userRes.rows[0] as {
      id: string;
      email: string;
      role: string;
      slug: string | null;
      organization_id: string | null;
      created_at: Date;
    } | undefined;
    if (!user) {
      await request.session.destroy();
      sendError(reply, 401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE, rid);
      return;
    }

    const tenantsRes = await pool.query(
      `SELECT t.id, t.name, t.slug, t.created_at, tm.role
       FROM tenant_memberships tm
       JOIN tenants t ON t.id = tm.tenant_id
       WHERE tm.user_id = $1::uuid
       ORDER BY t.created_at ASC`,
      [uid],
    );

    const tenants = tenantsRes.rows as Array<{
      id: string;
      name: string;
      slug: string | null;
      created_at: Date;
      role: string;
    }>;

    let active = request.session.activeTenantId ?? null;
    if (active && !tenants.some((t) => t.id === active)) {
      active = tenants[0]?.id ?? null;
      request.session.activeTenantId = active;
    }
    if (!active && tenants[0]) {
      active = tenants[0].id;
      request.session.activeTenantId = active;
    }

    request.platformContext.userId = uid;
    request.platformContext.tenantId = active;

    return {
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        slug: user.slug,
        organization_id: user.organization_id,
        created_at: user.created_at.toISOString(),
      },
      tenants: tenants.map((t) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
        role: t.role,
        created_at: t.created_at.toISOString(),
      })),
      active_tenant_id: active,
    };
  });
}
