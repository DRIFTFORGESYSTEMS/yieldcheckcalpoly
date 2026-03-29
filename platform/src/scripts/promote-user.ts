import { loadEnv } from "../config.js";
import { closePool, getPool } from "../db/pool.js";

async function main(): Promise<void> {
  const emailRaw = process.argv[2]?.trim();
  if (!emailRaw) {
    console.error("Usage: tsx src/scripts/promote-user.ts <email>");
    process.exit(1);
  }
  const email = emailRaw.toLowerCase();

  const env = loadEnv();
  const pool = getPool(env);

  const r = await pool.query(
    `UPDATE users SET role = 'owner' WHERE lower(email) = lower($1) RETURNING id, email, role`,
    [email],
  );

  if ((r.rowCount ?? 0) === 0) {
    console.error(`No user found with email: ${emailRaw}`);
    await closePool();
    process.exit(1);
  }

  const row = r.rows[0] as { id: string; email: string; role: string };
  console.info(`Promoted to owner: ${row.email} (${row.id})`);
  await closePool();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
