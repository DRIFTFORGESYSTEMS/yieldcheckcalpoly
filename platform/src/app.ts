import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import session from "@fastify/session";
import cors from "@fastify/cors";
import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import { ulid } from "ulid";
import type { Pool } from "pg";
import type { Env } from "./config.js";
import { sendError } from "./lib/errors.js";
import { registerAuditRoutes } from "./routes/audit.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerExportRoutes } from "./routes/export.js";
import { registerNotesRoutes } from "./routes/notes.js";
import { registerTenantRoutes } from "./routes/tenants.js";
import { registerPartnerPortalRoutes } from "./routes/partnerPortal.js";

function prependApiRewriteUrl(req: { url?: string | null }): string {
  const raw = req.url ?? "/";
  const qIndex = raw.indexOf("?");
  const pathPart = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
  const query = qIndex >= 0 ? raw.slice(qIndex) : "";
  const path = pathPart.length > 0 ? pathPart : "/";
  if (path === "/api" || path.startsWith("/api/")) {
    return raw;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `/api${normalized}${query}`;
}

export async function buildApp(env: Env, pool: Pool): Promise<FastifyInstance> {
  const prependApi =
    env.PLATFORM_PREPEND_API_PREFIX === "1" ||
    env.PLATFORM_PREPEND_API_PREFIX === "true";

  const serverOpts: FastifyServerOptions = {
    logger: {
      level: env.LOG_LEVEL === "silent" ? "silent" : env.LOG_LEVEL,
    },
    genReqId: (req) => {
      const incoming = req.headers["x-request-id"] ?? req.headers["x-correlation-id"];
      const s = Array.isArray(incoming) ? incoming[0] : incoming;
      if (typeof s === "string" && s.trim().length > 0 && s.length <= 128) {
        return s.trim();
      }
      return ulid();
    },
    requestIdHeader: "x-request-id",
    disableRequestLogging: true,
  };
  if (prependApi) {
    serverOpts.rewriteUrl = prependApiRewriteUrl;
  }

  const app = Fastify(serverOpts);

  app.decorate("pg", pool);

  app.addHook("onRequest", async (request, _reply) => {
    request.platformContext = { requestId: request.id };
  });

  app.addHook("onSend", async (request, reply, payload) => {
    reply.header("X-Request-Id", request.id);
    return payload;
  });

  app.addHook("onResponse", async (request, reply) => {
    const start = (request as { _platformStartedAt?: number })._platformStartedAt;
    const duration_ms =
      typeof start === "number" ? Math.round(performance.now() - start) : undefined;
    request.log.info({
      request_id: request.id,
      tenant_id: request.platformContext.tenantId ?? null,
      user_id: request.platformContext.userId ?? null,
      method: request.method,
      path: request.routeOptions.url ?? request.url.split("?")[0],
      status: reply.statusCode,
      duration_ms: duration_ms ?? null,
    });
  });

  app.addHook("onRequest", async (request) => {
    (request as { _platformStartedAt?: number })._platformStartedAt = performance.now();
  });

  await app.register(cookie);
  await app.register(session, {
    secret: env.SESSION_SECRET,
    cookieName: "df_sid",
    cookie: {
      path: "/",
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
    },
  });

  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: "1 minute",
    allowList: (req) => {
      const path = req.url.split("?")[0] ?? "";
      return (
        path === "/health" ||
        path === "/api/v1/health" ||
        path === "/api/v1/health/ready"
      );
    },
    addHeadersOnExceeding: { "x-ratelimit-limit": true, "x-ratelimit-remaining": true },
    addHeaders: { "x-ratelimit-limit": true, "x-ratelimit-remaining": true, "retry-after": true },
    errorResponseBuilder: (request, context) => {
      const rid = request.platformContext?.requestId ?? request.id;
      return {
        error: {
          code: "RATE_LIMITED" as const,
          message: `Rate limit exceeded, retry in ${context.after}`,
          request_id: rid,
        },
      };
    },
  });

  const corsOrigins = [
    ...(env.PLATFORM_PUBLIC_ORIGIN ? [env.PLATFORM_PUBLIC_ORIGIN.trim()] : []),
    ...(env.PLATFORM_CORS_ORIGIN
      ? env.PLATFORM_CORS_ORIGIN.split(",").map((o) => o.trim())
      : []),
  ].filter(Boolean);
  if (corsOrigins.length > 0) {
    await app.register(cors, {
      origin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
      credentials: true,
    });
  }

  await registerHealthRoutes(app, pool);
  await registerPartnerPortalRoutes(app, env);
  await registerAuthRoutes(app);
  await registerTenantRoutes(app);
  await registerExportRoutes(app);
  await registerAuditRoutes(app);
  await registerNotesRoutes(app);

  app.setErrorHandler((err, request, reply) => {
    const rid = request.platformContext?.requestId ?? request.id;
    request.log.error({ err, rid }, "request failed");
    if (reply.sent) return;
    const message =
      env.NODE_ENV === "production"
        ? "An unexpected error occurred"
        : err instanceof Error
          ? err.message
          : String(err);
    sendError(reply, 500, "INTERNAL_ERROR", message, rid);
  });

  return app;
}
