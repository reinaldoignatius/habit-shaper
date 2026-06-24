import { migrate } from "drizzle-orm/mysql2/migrator";
import { readdirSync } from "fs";
import { resolve } from "path";
import { fileURLToPath } from "url";
import { db, pool } from "./client.js";

export async function runMigrations() {
  const folder = resolve("./drizzle");
  const files = readdirSync(folder).filter((f) => f.endsWith(".sql")).sort();
  console.log(`[migrate] folder: ${folder}`);
  console.log(`[migrate] found ${files.length} migration(s):`, files);
  await migrate(db, { migrationsFolder: folder });
  console.log("[migrate] all migrations applied");
}

// Allow running directly: `tsx src/db/migrate.ts`
const isMain = fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  runMigrations()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[migrate] failed", err);
      process.exit(1);
    });
}
