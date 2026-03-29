import archiver from "archiver";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { writeAuditEvent } from "../lib/audit.js";
import { toCsv } from "../lib/csv.js";
import { sendError, UNAUTHENTICATED_MESSAGE } from "../lib/errors.js";
import { userHasTenantAccess, userIsTenantAdmin } from "../lib/tenant.js";

const tenantIdParam = z.object({
  tenantId: z.string().uuid(),
});

export async function registerExportRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/api/v1/tenants/:tenantId/export",
    {
      config: {
        rateLimit: {
          max: 30,
          timeWindow: "1 hour",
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
      request.platformContext.userId = uid;

      const parsed = tenantIdParam.safeParse(request.params);
      if (!parsed.success) {
        sendError(
          reply,
          400,
          "VALIDATION_ERROR",
          "One or more fields are invalid.",
          rid,
          parsed.error.issues.map((e) => ({
            field: e.path.join(".") || "params",
            issue: e.message,
          })),
        );
        return;
      }

      const { tenantId } = parsed.data;
      const pool = app.pg;

      const member = await userHasTenantAccess(pool, uid, tenantId);
      if (!member) {
        sendError(
          reply,
          403,
          "TENANT_MISMATCH",
          "You do not have access to this tenant or partner scope.",
          rid,
        );
        return;
      }

      const admin = await userIsTenantAdmin(pool, uid, tenantId);
      if (!admin) {
        sendError(reply, 403, "FORBIDDEN", "Tenant admin role required for export.", rid);
        return;
      }

      const [notesRes, auditRes] = await Promise.all([
        pool.query(
          `SELECT id, tenant_id, title, body, created_at, updated_at
           FROM notes WHERE tenant_id = $1::uuid ORDER BY updated_at ASC`,
          [tenantId],
        ),
        pool.query(
          `SELECT id, tenant_id, actor_id, action, resource_type, resource_id, metadata, created_at
           FROM audit_events WHERE tenant_id = $1::uuid ORDER BY created_at ASC`,
          [tenantId],
        ),
      ]);

      const noteRows = notesRes.rows as Array<{
        id: string;
        tenant_id: string;
        title: string;
        body: string;
        created_at: Date;
        updated_at: Date;
      }>;

      const auditRows = auditRes.rows as Array<{
        id: string;
        tenant_id: string;
        actor_id: string | null;
        action: string;
        resource_type: string | null;
        resource_id: string | null;
        metadata: unknown;
        created_at: Date;
      }>;

      const notesCsv = toCsv(
        ["id", "tenant_id", "title", "body", "created_at", "updated_at"],
        noteRows.map((n) => [
          n.id,
          n.tenant_id,
          n.title,
          n.body,
          n.created_at.toISOString(),
          n.updated_at.toISOString(),
        ]),
      );

      const auditCsv = toCsv(
        [
          "id",
          "tenant_id",
          "actor_id",
          "action",
          "resource_type",
          "resource_id",
          "metadata",
          "created_at",
        ],
        auditRows.map((a) => [
          a.id,
          a.tenant_id,
          a.actor_id ?? "",
          a.action,
          a.resource_type ?? "",
          a.resource_id ?? "",
          JSON.stringify(a.metadata ?? {}),
          a.created_at.toISOString(),
        ]),
      );

      await writeAuditEvent(pool, {
        tenantId,
        actorId: uid,
        action: "tenant.export",
        resourceType: "tenant",
        resourceId: tenantId,
        metadata: {
          format: "zip",
          notes_count: noteRows.length,
          audit_events_count: auditRows.length,
        },
      });

      const archive = archiver("zip", { zlib: { level: 6 } });
      archive.on("error", (err: Error) => {
        request.log.error({ err, rid }, "export archive failed");
        if (!reply.sent) {
          sendError(reply, 500, "INTERNAL_ERROR", "Export failed.", rid);
        }
      });

      reply
        .header("Content-Type", "application/zip")
        .header(
          "Content-Disposition",
          `attachment; filename="driftforge-tenant-${tenantId}-export.zip"`,
        );

      archive.append(Buffer.from(notesCsv, "utf8"), { name: "notes.csv" });
      archive.append(Buffer.from(auditCsv, "utf8"), { name: "audit_events.csv" });

      const out = reply.send(archive);
      archive.finalize();
      return out;
    },
  );
}
