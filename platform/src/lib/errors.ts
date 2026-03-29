import type { FastifyReply } from "fastify";

/** §3 — use with HTTP 401 and `UNAUTHENTICATED` (do not leak why auth failed). */
export const UNAUTHENTICATED_MESSAGE = "Unauthorized.";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "BAD_REQUEST"
  | "UNAUTHENTICATED"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "TENANT_FORBIDDEN"
  | "TENANT_MISMATCH"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "SERVICE_UNAVAILABLE"
  | "BAD_GATEWAY"
  | "INTERNAL_ERROR";

export function sendError(
  reply: FastifyReply,
  status: number,
  code: ErrorCode,
  message: string,
  requestId: string,
  details?: Array<{ field: string; issue: string }>,
): void {
  const body: Record<string, unknown> = {
    error: {
      code,
      message,
      request_id: requestId,
    },
  };
  if (details?.length) {
    (body.error as Record<string, unknown>).details = details;
  }
  reply.header("X-Request-Id", requestId);
  reply.status(status).send(body);
}
