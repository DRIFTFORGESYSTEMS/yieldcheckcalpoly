import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PLATFORM_PORT: z.coerce.number().int().positive().default(8080),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  /** Supabase API key (e.g. service_role or anon) when calling Supabase from this service — server-only; set in Render dashboard. */
  SUPABASE_KEY: z.string().optional(),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must be at least 32 characters"),
  /** Comma-separated browser origins allowed with credentials (dev / multi-origin). */
  PLATFORM_CORS_ORIGIN: z.string().optional(),
  /** Canonical public origin; if set, appended to the CORS allowlist (see §6 CONTRACTS). */
  PLATFORM_PUBLIC_ORIGIN: z.string().optional(),
  /**
   * When `1` or `true`: rewrite incoming URLs to prefix `/api` when the path does not already start with `/api`.
   * Use on DigitalOcean (or similar) when the ingress forwards to the container **without** the public `/api` segment.
   */
  PLATFORM_PREPEND_API_PREFIX: z.string().optional(),
  PLATFORM_BOOTSTRAP_EMAIL: z.string().email().optional(),
  PLATFORM_BOOTSTRAP_PASSWORD: z.string().min(8).optional(),
  /** Server-only; used by FrameLogic Pro bid analysis proxy. */
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().optional(),
  /** Hex color for partner portal “capacity green” (traffic light G, accents). Public theme endpoint. */
  PARTNER_PORTAL_CAPACITY_GREEN: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "must be #RRGGBB")
    .optional(),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

export function loadEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join("; ");
    throw new Error(`Invalid environment: ${msg}`);
  }
  cached = parsed.data;
  return parsed.data;
}

/** Server-only third-party credentials; never expose to clients. */
export function thirdPartySecrets(): Record<string, string | undefined> {
  return {
    // Add named keys as integrations land; read only from process.env here.
    exampleVendorApiKey: process.env.EXAMPLE_VENDOR_API_KEY,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    supabaseKey: process.env.SUPABASE_KEY,
  };
}
