import type { Pool } from "pg";

declare module "fastify" {
  interface FastifyInstance {
    pg: Pool;
  }

  /** Session fields persisted by @fastify/session (cookie-backed). */
  interface Session {
    userId?: string;
    activeTenantId?: string | null;
  }

  interface FastifyRequest {
    platformContext: {
      requestId: string;
      userId?: string;
      tenantId?: string | null;
    };
  }
}
