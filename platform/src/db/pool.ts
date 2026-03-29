import pg from "pg";
import type { Env } from "../config.js";

const { Pool } = pg;

let pool: pg.Pool | null = null;

export function getPool(env: Env): pg.Pool {
  if (!pool) {
    pool = new Pool({ connectionString: env.DATABASE_URL, max: 20 });
  }
  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
