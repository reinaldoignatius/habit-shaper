import { sql } from "drizzle-orm";
import { db, pool } from "./client.js";
import { runMigrations } from "./migrate.js";
import { seed } from "./seed.js";

export async function reset() {
  console.log("[reset] dropping all tables…");
  await db.execute(sql`SET FOREIGN_KEY_CHECKS = 0`);
  await db.execute(sql`DROP TABLE IF EXISTS goals`);
  await db.execute(sql`DROP TABLE IF EXISTS habit_logs`);
  await db.execute(sql`DROP TABLE IF EXISTS habits`);
  await db.execute(sql`DROP TABLE IF EXISTS users`);
  await db.execute(sql`DROP TABLE IF EXISTS quotes`);
  await db.execute(sql`DROP TABLE IF EXISTS __drizzle_migrations`);
  await db.execute(sql`SET FOREIGN_KEY_CHECKS = 1`);
  console.log("[reset] tables dropped");

  await runMigrations();
  await seed();
}

import { fileURLToPath } from "url";
const isMain = fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  reset()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[reset] failed", err);
      process.exit(1);
    });
}
