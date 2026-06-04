import { migrate } from "drizzle-orm/mysql2/migrator";
import { db, pool } from "./client.js";

export async function runMigrations() {
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("[migrate] migrations applied");
}

// Allow running directly: `tsx src/db/migrate.ts`
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  runMigrations()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[migrate] failed", err);
      process.exit(1);
    });
}
