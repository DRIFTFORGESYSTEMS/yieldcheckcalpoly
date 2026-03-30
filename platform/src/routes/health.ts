import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { sendError } from "../lib/errors.js";

export async function registerHealthRoutes(app: FastifyInstance, pool: Pool): Promise<void> {
  /** Minimal liveness for external pings (e.g. Render free tier keep-warm). */
  app.get("/health", async (_request, reply) => {
    reply.header("Cache-Control", "no-store");
    return { status: "ok" };
  });

  app.get("/api/v1/health", async (_request, reply) => {
    reply.header("Cache-Control", "no-store");
    return { status: "ok", service: "platform" };
  });

  app.get("/api/v1/health/ready", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    const rid = request.platformContext.requestId;
    try {
      await pool.query("SELECT 1");
      return { status: "ok", service: "platform", database: "up" };
    } catch {
      sendError(reply, 503, "SERVICE_UNAVAILABLE", "Database unavailable", rid);
      return;
    }
  });
}
