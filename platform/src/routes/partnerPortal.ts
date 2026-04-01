import type { FastifyInstance } from "fastify";
import type { Env } from "../config.js";

const DEFAULT_CAPACITY_GREEN = "#00D4B4";

/**
 * Public read-only branding/theme for the static partner portal.
 * Partner UI fetches this to set CSS variables (e.g. capacity “green”).
 */
export async function registerPartnerPortalRoutes(app: FastifyInstance, env: Env): Promise<void> {
  app.get("/api/v1/partner-portal/theme", async (_request, reply) => {
    reply.header("Cache-Control", "public, max-age=300");
    return {
      capacity_green: env.PARTNER_PORTAL_CAPACITY_GREEN ?? DEFAULT_CAPACITY_GREEN,
    };
  });
}
