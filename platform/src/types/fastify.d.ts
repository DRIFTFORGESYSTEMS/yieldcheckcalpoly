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
    /** Populated in `app.ts` `onRequest`; extended by route hooks / preHandlers. */
    platformContext: {
      requestId: string;
      userId?: string;
      /** Active tenant from session / `X-Tenant-Id` (see `resolveTenantForRequest`). */
      tenantId?: string | null;
      /**
       * Home / primary org from `users.organization_id` (→ `tenants.id`), set by `isAdmin` when applicable.
       */
      organizationId?: string | null;
    };
  }
}
