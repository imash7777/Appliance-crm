// Runs on every Vercel deploy: update the database tables, make sure the admin exists, then build.
import { execSync } from "node:child_process";
const run = (cmd) => execSync(cmd, { stdio: "inherit" });

if (process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL) {
  run("node scripts/migrate.mjs");
  if (process.env.SEED_ADMIN_EMAIL && process.env.SEED_ADMIN_PASSWORD) {
    run("npx tsx scripts/seed.ts");
  }
} else {
  console.log("No database URL set – skipping migrations.");
}
run("npx next build");
