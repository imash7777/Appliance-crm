// Creates the first admin, the price list, default settings and (optionally) demo data.
// Run: npm run db:seed      (set SEED_DEMO=false for a real database)
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import * as s from "../src/db/schema";
import { sslFor } from "../src/db/ssl";

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
const pool = new Pool({ connectionString: url, ssl: sslFor(url) });
const db = drizzle(pool, { schema: s });

async function main() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? "admin@example.com").toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "change-me-now";
  const demo = process.env.SEED_DEMO !== "false";

  // 1. First admin
  await db.insert(s.users).values({
    email: adminEmail, name: "Owner", role: "ADMIN",
    passwordHash: await bcrypt.hash(adminPassword, 12),
  }).onConflictDoNothing();

  // 2. Price list (edit in the app later)
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.repairServices);
  if (n === 0) {
    const services: [string, number][] = [
      ["Service Diagnostic fee", 8500],
      ["Labor – Oven repair", 25000],
      ["Labor – Range repair", 25000],
      ["Labor – Cooktop repair", 22500],
      ["Labor – Stove repair", 22500],
      ["Labor – Washer repair", 22500],
      ["Labor – Dryer repair", 20000],
      ["Labor – Freezer repair", 27500],
      ["Labor – Wine Cooler repair", 27500],
      ["Labor – Dishwasher repair", 20000],
      ["Labor – Refrigerator repair", 30000],
      ["Compressor replacement", 95000],
      ["Shipping and Handling", 2500],
    ];
    await db.insert(s.repairServices).values(services.map(([name, priceCents]) => ({ name, priceCents })));
  }

  // 3. Default settings
  const defaults: Record<string, unknown> = {
    "company.name": "Iron Crest Appliance Repair",
    "company.phone": "",
    "company.email": "",
    "company.website": "ironscrest.com",
    "company.address": "",
    "invoice.taxRateBps": 700,
    "invoice.dueDays": 10,
    "notify.delayMinutes": 0,
    "notify.smsEnabled": false,
    "reports.reviewBonusCents": 1000, // paid to the technician per Google review
  };
  for (const [key, value] of Object.entries(defaults)) {
    await db.insert(s.settings).values({ key, value }).onConflictDoNothing();
  }

  // 4. Fictional demo accounts + sample jobs so every screen has something to show
  if (demo) {
    const pw = await bcrypt.hash("demo1234", 12);
    await db.insert(s.users).values([
      { email: "callcenter@example.com", name: "Dana (Call center)", role: "CALL_CENTER", passwordHash: pw },
      { email: "tech@example.com", name: "Alex (Technician)", role: "TECHNICIAN", passwordHash: pw },
    ]).onConflictDoNothing();
    const cc = await db.query.users.findFirst({ where: (u, { eq }) => eq(u.email, "callcenter@example.com") });
    const tech = await db.query.users.findFirst({ where: (u, { eq }) => eq(u.email, "tech@example.com") });

    const [{ c }] = await db.select({ c: sql<number>`count(*)::int` }).from(s.customers);
    if (c === 0 && cc && tech) {
      const [c1, c2] = await db.insert(s.customers).values([
        { name: "Jane Sample", phone: "(412) 555-0101", email: "jane@example.com", address: "100 Example St, Pittsburgh, PA 15222" },
        { name: "Mark Test", phone: "(412) 555-0102", address: "200 Demo Ave, Pittsburgh, PA 15206" },
      ]).returning();
      const [j1, j2] = await db.insert(s.jobs).values([
        { title: "Refrigerator not cooling", applianceType: "Refrigerator", brand: "Samsung", customerId: c1.id,
          address: c1.address, technicianId: tech.id, createdById: cc.id, status: "ASSIGNED",
          preferredDate: new Date().toISOString().slice(0, 10), timeWindow: "8:00 AM - 12:00 PM", windowStart: "08:00", totalCents: 8500 },
        { title: "Washer won't drain", applianceType: "Washer", brand: "LG", customerId: c2.id,
          address: c2.address, createdById: cc.id, status: "NEW_ORDER" },
      ]).returning();
      await db.insert(s.jobStatusHistory).values([
        { jobId: j1.id, toStatus: "NEW_ORDER", changedById: cc.id },
        { jobId: j1.id, fromStatus: "NEW_ORDER", toStatus: "ASSIGNED", changedById: cc.id },
        { jobId: j2.id, toStatus: "NEW_ORDER", changedById: cc.id },
      ]);
    }
  }
  console.log(`Seed done. Admin login: ${adminEmail}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => pool.end());
