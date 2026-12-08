# Appliance CRM

Admin system for an appliance repair company: jobs, customers, price list, invoices,
calendar, map, notifications and user accounts for admins, call center staff and technicians.
Built from the spec "Appliance Repair CRM: full build spec for Claude Code".

**Status:** login, roles and the **technician job report system** are live:

- Technicians (phone-friendly): New job report – date, job #, appliance, problem, work done, job cost,
  payment method, parts (cost, where bought: eBay / Marcone / V&V Appliance Parts / Amazon / Parts Dr / Other,
  receipt photo or PDF), Google review yes/no. "My reports" with today / week / month totals.
- Admin dashboard: any period (today, week, month, custom), per-technician jobs, job total, parts, after parts,
  average per job, jobs per day worked, reviews and review bonus ($10 each, changeable in Settings),
  jobs per day / week / month chart, parts spend by store with receipt count, CSV export.
- Team page: add technicians, reset passwords, deactivate.

The full CRM screens (jobs, customers, invoices, calendar, map…) are hidden from the menu until built.

## What's inside

| Part | Tool |
| --- | --- |
| App | Next.js 16 (App Router, TypeScript), Tailwind CSS 4, lucide icons |
| Database | Postgres + Drizzle ORM (schema in `src/db/schema.ts`, migrations in `drizzle/`) |
| Login | Email + password (bcrypt), signed session cookie backed by a `sessions` table |

Security already in place: hashed passwords, sessions you can revoke, role checks on the server
in every page (`src/lib/auth.ts`), login rate limit (5 failed tries per email or IP per 15 min),
suspended/inactive users blocked, every login and failed login written to `audit_logs`.

Who sees what is set in one file: `src/lib/permissions.ts`.
Technicians only see their own jobs and never see Customers, Invoices, Technicians or Settings.

## Run it on your computer

You need Node.js 20+ and a Postgres database (free at supabase.com or neon.tech, or local).

```bash
npm install
cp .env.example .env        # then fill in DATABASE_URL and SESSION_SECRET
npm run db:migrate          # creates the tables
npm run db:seed             # first admin + price list + demo data
npm run dev                 # open http://localhost:3000
```

Demo logins created by the seed (fictional data):

| Role | Email | Password |
| --- | --- | --- |
| Admin | value of `SEED_ADMIN_EMAIL` (default admin@example.com) | value of `SEED_ADMIN_PASSWORD` (default change-me-now) |
| Call center | callcenter@example.com | demo1234 |
| Technician | tech@example.com | demo1234 |

For a real database run `SEED_DEMO=false npm run db:seed` so no demo users are created,
and use a strong admin password.

## Useful commands

- `npm run db:generate` – after changing `src/db/schema.ts`, makes a new migration file
- `npm run db:migrate` – applies migrations to the database
- `npm run db:studio` – browse the database in your browser
- `npm run lint` / `npm run build`

## Put it online (step 9, can be done early)

1. Push this folder to a private GitHub repo.
2. Create a project on vercel.com from that repo.
3. Add the environment variables `DATABASE_URL` and `SESSION_SECRET` in Vercel.
4. Run `npm run db:migrate` and `npm run db:seed` once against the production database.
5. In Vercel → Domains, add `admin.yourdomain.com` and set the DNS record it shows you.

## Build order (spec section 8)

1. ✅ Project setup, database, login, roles, sidebar layout
2. Customers and Repair Services
3. Jobs list, job page, status workflow and history
4. Invoices, PDF, signature, email
5. Calendar
6. Map with geocoding and pins
7. Technician mobile view: On The Way, signature, complete
8. Notifications with delay and cancel, SMS
9. Settings, two-factor login, system logs, polish, deploy
