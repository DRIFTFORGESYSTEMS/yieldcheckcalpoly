import { loadEnv } from "./config.js";
import { buildApp } from "./app.js";
import { closePool, getPool } from "./db/pool.js";

async function main(): Promise<void> {
  const env = loadEnv();
  const pool = getPool(env);
  const app = await buildApp(env, pool);

  const close = async (): Promise<void> => {
    await app.close();
    await closePool();
  };

  process.on("SIGINT", () => {
    void close().then(() => process.exit(0));
  });
  process.on("SIGTERM", () => {
    void close().then(() => process.exit(0));
  });

  const port = Number(process.env.PORT) || env.PLATFORM_PORT || 3000;
  await app.listen({ port, host: "0.0.0.0" });
  app.log.info(`Platform listening on ${port} (PORT / PLATFORM_PORT)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
