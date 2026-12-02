# Notes for Claude Code

@AGENTS.md

This is the Appliance Repair CRM. The full product spec is the doc
"Appliance Repair CRM: full build spec for Claude Code"; README.md lists the build order and progress.

Conventions:
- Database: Drizzle ORM on Postgres (chosen over Prisma, which needs engine downloads). Schema: `src/db/schema.ts`.
  After a schema change run `npm run db:generate` then `npm run db:migrate`. Money is integer cents.
- Every page starts with `await requirePage("/path")`; every server action with `await requireRole(...)`.
  Add new pages to `NAV` in `src/lib/permissions.ts` with the roles allowed.
- Technicians may only read/write jobs where `technicianId = user.id`. Enforce it in the query, not just the UI.
- Log important actions with `audit()` from `src/lib/auth.ts`.
- Cache Components is intentionally off (all pages are per-user and dynamic).
- Never import `src/db` from client components.
