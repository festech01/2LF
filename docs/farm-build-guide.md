# 2LF Integrated Farms

Step 1 provides the Supabase database schema and the build plan for a mobile-first farm ledger. The frontend, API routes, and deployment are planned.

## Database

[Initial migration](../supabase/migrations/20261129000100_farm_schema.sql) targets a fresh Supabase project using PostgreSQL 15 or newer. It creates these relations.

| Relation | Purpose |
| --- | --- |
| farm_units | BSF, Poultry, Fishery, Piggery, and Store |
| staff | Auth user ID, display name, role, and active status |
| staff_units | Assignments linking each worker to one or more units |
| farm_records | Dated expenses, sales, feed use, harvests, and mortality |
| record_changes | Correction reason, founder, timestamp, revision, and before/after values |
| investor_reports | Monthly narrative and the metrics snapshot used to generate it |
| unit_month_totals | Revenue and expenses per unit and calendar month |

## Planned layout

```text
src/
  app/
    layout.tsx, globals.css, page.tsx, manifest.ts
    login/page.tsx
    auth/confirm/route.ts
    worker/page.tsx
    admin/layout.tsx
    admin/page.tsx
    admin/ledger/page.tsx
    admin/staff/page.tsx
    admin/reports/page.tsx
    api/notes/parse/route.ts
    api/staff/route.ts
    api/reports/monthly/route.ts
  components/
    DailyRecordForm.tsx, NoteReview.tsx, UnitProfitChart.tsx
    LedgerTable.tsx, CorrectionForm.tsx, PwaRegistration.tsx
  lib/
    supabase/browser.ts, supabase/server.ts, supabase/admin.ts
    auth.ts, records.ts, metrics.ts, openai.ts, database.types.ts
public/
  icons/
  sw.js
supabase/
  migrations/
  tests/farm_access.sql
.env.example
package.json
next.config.ts
```

## Build and deployment sequence

1. **Migration and access tests.** Apply the migration to a fresh development database. Create a founder through trusted setup using the exact Auth user UUID, then create two workers with different units. Verify that each can submit only to assigned units. Check that workers cannot read the ledger, change amounts, delete records, or submit while inactive.
2. **Configuration and clients.** Set up Next.js, TypeScript, and Tailwind. In the browser use only the Supabase URL and publishable key. Keep the Supabase secret and OpenAI key in server-only environment variables. Generate database types and use the signed-in client for ordinary database operations.
3. **Sign-in and navigation.** Implement invitation confirmation and role-based routing. Check current active status on protected routes. Founders land on KPIs and workers land on the entry form.
4. **Staff management.** Verify an active founder before using the privileged client. Create a profile inactive, assign units, then activate it. Make retries resume incomplete invitations and guard against deactivating the last founder.
5. **Daily records.** Use large labelled buttons and numeric keyboards. Preselect the unit for workers with one assignment. Keep a stable client entry UUID on retries. Request an insertion acknowledgement without requesting a returned ledger row. Record NGN on sales and expenses. Track feed use, harvest, and mortality separately to avoid double-counting.
6. **AI quick entry.** Parse the note on the server into a validated draft. Ask for missing units, quantities, or amounts. Show a review screen and save only after confirmation.
7. **Dashboard.** Format amounts in Naira. Use farm dates and Africa/Lagos as the default local timezone. Net profit equals revenue less expenses. Margin equals profit divided by revenue, expressed as a percentage. Compare revenue with the prior month. Label partial months and show an em dash for an undefined percentage. Include Store in totals and show its contribution separately from the four production units. Subscribe to ledger changes and refresh on reconnect.
8. **Corrections.** Filter by date, worker, and unit. Require a reason and the next revision number. For a duplicate entry, void the record to retain its history. Test competing edits from two founder sessions.
9. **Monthly reports.** Calculate metrics in code and pass only the aggregates to OpenAI. Persist the reviewed figures with each generated narrative. Founders review and share reports.
10. **PWA and deployment.** Use Forest Green (#1B4332), Harvest Gold (#D97706), and a light background (#F8FAFC). Register the service worker and cache the static app shell. Keep private data out of shared caches. Configure HTTPS, production environment variables, and the invitation redirect. Apply the tested migration to a separate production database.

## Acceptance check

Submit a Fishery sale from a worker's phone. Check that the founder's computer receives the update and shows the new monthly total. Correct the amount as founder and confirm that the total changes and the original amount remains visible in the audit trail.
