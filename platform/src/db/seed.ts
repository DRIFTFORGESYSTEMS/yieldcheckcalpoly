import argon2 from "argon2";
import { loadEnv } from "../config.js";
import { closePool, getPool } from "./pool.js";

async function main(): Promise<void> {
  const env = loadEnv();
  const email = env.PLATFORM_BOOTSTRAP_EMAIL;
  const password = env.PLATFORM_BOOTSTRAP_PASSWORD;
  if (!email || !password) {
    console.info("Skip seed: set PLATFORM_BOOTSTRAP_EMAIL and PLATFORM_BOOTSTRAP_PASSWORD");
    await closePool();
    return;
  }

  const pool = getPool(env);
  const hash = await argon2.hash(password);
  const r = await pool.query(
    `INSERT INTO users (email, password_hash)
     VALUES ($1, $2)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
     RETURNING id`,
    [email.toLowerCase(), hash],
  );
  console.info(`Bootstrap user ready: ${email} (${r.rows[0]?.id})`);
  await closePool();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
