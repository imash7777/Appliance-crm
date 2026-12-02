import "dotenv/config";
import { defineConfig } from "drizzle-kit";
import { sslFor } from "./src/db/ssl";

// Migrations use the Session pooler (MIGRATION_DATABASE_URL) when set, otherwise DATABASE_URL.
const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL!;

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: sslFor(url) ? { url, ssl: sslFor(url) } : { url },
});
