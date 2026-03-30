import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { writeAuditEvent } from "../lib/audit.js";
import { sendError } from "../lib/errors.js";
import { resolveTenantForRequest } from "../lib/tenantRequest.js";
import * as notesRepo from "../repos/notesRepo.js";

/** Canonical contract path + production alias (some clients call `/api/notes` without `v1`). */
const NOTE_PATH_BASES = ["/api/v1/notes", "/api/notes"] as const;

const createBody = z.object({
  title: z.string().max(500).default(""),
  body: z.string().max(100_000).default(""),
});

const patchBody = z.object({
  title: z.string().max(500).optional(),
  body: z.string().max(100_000).optional(),
});

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

function serializeNote(row: notesRepo.NoteRow) {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    title: row.title,
    body: row.body,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function registerNotesForBase(app: FastifyInstance, base: string): void {
  app.get(base, async (request, reply) => {
    const rid = request.platformContext.requestId;
    const tenantId = await resolveTenantForRequest(app, request, reply);
    if (!tenantId) return;

    const parsed = listQuery.safeParse(request.query);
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

    const rows = await notesRepo.listNotes(app.pg, tenantId, parsed.data.limit);
    return { items: rows.map(serializeNote) };
  });

  app.post(
    base,
    {
      config: {
        rateLimit: { max: 120, timeWindow: "1 minute" },
      },
    },
    async (request, reply) => {
      const rid = request.platformContext.requestId;
      const tenantId = await resolveTenantForRequest(app, request, reply);
      if (!tenantId) return;

      const uid = request.session.userId!;
      const parsed = createBody.safeParse(request.body ?? {});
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

      const row = await notesRepo.insertNote(app.pg, tenantId, parsed.data.title, parsed.data.body);
      await writeAuditEvent(app.pg, {
        tenantId,
        actorId: uid,
        action: "note.created",
        resourceType: "note",
        resourceId: row.id,
        metadata: { title: row.title },
      });

      reply.code(201);
      return serializeNote(row);
    },
  );

  const itemPath = `${base}/:id`;

  app.get(itemPath, async (request, reply) => {
    const rid = request.platformContext.requestId;
    const tenantId = await resolveTenantForRequest(app, request, reply);
    if (!tenantId) return;

    const idParse = z.string().uuid().safeParse((request.params as { id: string }).id);
    if (!idParse.success) {
      sendError(reply, 400, "VALIDATION_ERROR", "Invalid note id", rid, [
        { field: "id", issue: "invalid_format" },
      ]);
      return;
    }

    const row = await notesRepo.getNoteById(app.pg, tenantId, idParse.data);
    if (!row) {
      sendError(reply, 404, "NOT_FOUND", "Note not found", rid);
      return;
    }
    return serializeNote(row);
  });

  app.patch(
    itemPath,
    {
      config: {
        rateLimit: { max: 120, timeWindow: "1 minute" },
      },
    },
    async (request, reply) => {
      const rid = request.platformContext.requestId;
      const tenantId = await resolveTenantForRequest(app, request, reply);
      if (!tenantId) return;

      const uid = request.session.userId!;
      const idParse = z.string().uuid().safeParse((request.params as { id: string }).id);
      if (!idParse.success) {
        sendError(reply, 400, "VALIDATION_ERROR", "Invalid note id", rid, [
          { field: "id", issue: "invalid_format" },
        ]);
        return;
      }

      const parsed = patchBody.safeParse(request.body ?? {});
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

      const existing = await notesRepo.getNoteById(app.pg, tenantId, idParse.data);
      if (!existing) {
        sendError(reply, 404, "NOT_FOUND", "Note not found", rid);
        return;
      }

      const title = parsed.data.title ?? existing.title;
      const body = parsed.data.body ?? existing.body;
      const row = await notesRepo.updateNote(app.pg, tenantId, idParse.data, title, body);
      if (!row) {
        sendError(reply, 404, "NOT_FOUND", "Note not found", rid);
        return;
      }

      await writeAuditEvent(app.pg, {
        tenantId,
        actorId: uid,
        action: "note.updated",
        resourceType: "note",
        resourceId: row.id,
        metadata: {},
      });

      return serializeNote(row);
    },
  );

  app.delete(
    itemPath,
    {
      config: {
        rateLimit: { max: 60, timeWindow: "1 minute" },
      },
    },
    async (request, reply) => {
      const rid = request.platformContext.requestId;
      const tenantId = await resolveTenantForRequest(app, request, reply);
      if (!tenantId) return;

      const uid = request.session.userId!;
      const idParse = z.string().uuid().safeParse((request.params as { id: string }).id);
      if (!idParse.success) {
        sendError(reply, 400, "VALIDATION_ERROR", "Invalid note id", rid, [
          { field: "id", issue: "invalid_format" },
        ]);
        return;
      }

      const deleted = await notesRepo.deleteNote(app.pg, tenantId, idParse.data);
      if (!deleted) {
        sendError(reply, 404, "NOT_FOUND", "Note not found", rid);
        return;
      }

      await writeAuditEvent(app.pg, {
        tenantId,
        actorId: uid,
        action: "note.deleted",
        resourceType: "note",
        resourceId: idParse.data,
        metadata: {},
      });

      reply.code(204);
      return;
    },
  );
}

export async function registerNotesRoutes(app: FastifyInstance): Promise<void> {
  for (const base of NOTE_PATH_BASES) {
    registerNotesForBase(app, base);
  }
}
