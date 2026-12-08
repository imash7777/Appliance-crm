// Creates/updates the database tables. Prints a clear reason if it can't connect.
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!url) { console.error("No MIGRATION_DATABASE_URL or DATABASE_URL set."); process.exit(1); }

let parsed;
try { parsed = new URL(url); } catch {
  console.error("❌ The database address is not a valid URL. Check for spaces, quotes, or a password with @ # / : ? characters.");
  process.exit(1);
}
const local = ["localhost", "127.0.0.1"].includes(parsed.hostname);
console.log(`Connecting to ${parsed.hostname}:${parsed.port || 5432} as ${decodeURIComponent(parsed.username)} …`);
if (parsed.password.includes("YOUR-PASSWORD") || parsed.password.startsWith("%5B")) {
  console.error("❌ The address still contains the [YOUR-PASSWORD] placeholder. Replace it with your real database password (no brackets).");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: false }, max: 1, connectionTimeoutMillis: 15000 });
try {
  await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  console.log("✅ Database tables are up to date.");
} catch (e) {
  const msg = String(e?.cause?.message ?? e?.message ?? e);
  console.error("❌ Could not update the database:", msg);
  if (/password authentication failed/i.test(msg)) console.error("   → The password in the address is wrong. Reset it in Supabase (Settings → Database) and update the Vercel variable.");
  if (/Tenant or user not found/i.test(msg)) console.error("   → The user name should look like postgres.yourprojectref – copy the address again from Supabase → Connect.");
  if (/ENOTFOUND|getaddrinfo/i.test(msg)) console.error("   → The host name is wrong. Copy the Session pooler address again from Supabase → Connect.");
  if (/timeout|ETIMEDOUT/i.test(msg)) console.error("   → Could not reach the database. Use the pooler address (aws-…pooler.supabase.com), not db.….supabase.co.");
  process.exitCode = 1;
} finally {
  await pool.end();
}
