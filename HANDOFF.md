# Ella's Couture: project handoff

Paste this file (or point to it) at the start of a new chat, together with the latest project zip.
Check the zip first: the real Phase 4 zip is about 500 KB and holds about 222 files. If yours is a few KB, it is not the project.
It records what exists, the decisions already made, and what is next, so nothing has to be re-explained.

## 1. What this is
A full-stack platform for a Nigerian fashion atelier (Abuja): public website, a client dashboard ("My Atelier"),
and a studio admin. Reference app for UX: Tailora (iOS).

Stack: React + Vite client, Express server, Supabase (Postgres + auth), Paystack (payments), Cloudinary (images).
Deploys to Vercel (see `vercel.json`, `api/`). Layout: `client/`, `server/`, `server/supabase/` (SQL), `scripts/`.

Design language: ink / ivory / gold, Bodoni serif numerals, tape-measure ruler strips, running-stitch dividers,
order stages shown as buttons on a thread. Light and dark themes, mobile-first (floating dock on phones, rail on desktop).
UI kit note: form inputs use **floating labels**, so never pass `placeholder` to `Field`/`Area` (it overlaps the label); use `hint`.

## 2. Phases completed (all delivered as zips)
- **Rebuild ("The Atelier")**: admin (dashboard, orders, customers CRM, measurements with body map, schedule, invoices, finance, inventory, products, team, inbox, settings), client dashboard, public site.
- **Phase 0**: roles (owner / front desk / tailor), audit log, two-step login (TOTP + backup codes).
- **Phase 1**: Follow-ups page (studio sends its own WhatsApp/SMS; no paid service), customer self-reschedule of fittings.
- **Phase 2**: reviews, costing and profit per order, expense receipt photos, tax/VAT report, vendors + purchase orders + Reorder, invoice currency + language.
- **Phase 3 (Agreements)**: online quote requests with a price estimator and resumable drafts, client approvals (quote, design), contracts with e-signature, event countdown (works backwards from the event date), unfinished-quote nudges.
- **Phase 4 (Measurements and design)**: measurement requests (client self-measures from a link, with guide), repeat-order and alteration shortcuts, shared moodboard per order, pattern & design library.

Migrations to run in Supabase, in order: `migration_v4.sql` ... `migration_v6.sql`, **`migration_v7.sql`**, **`migration_v8.sql`**
(each has a matching `check_migration_*.sql`, every row should say `true`). All are idempotent. Until v7/v8 are run the app keeps
working for customers (see `server/src/lib/schema.js`) and the new admin screens say which file to run.

## 3. Rules the codebase follows (keep doing these)
1. **Permissions are one table**: `server/src/lib/rules.js`. Every `/api/admin` endpoint needs a rule; no rule = owner only.
   `npm test` fails if a route is added without one (`server/test/permissions.test.js`; add new route files to `ADMIN_FILES` there).
   Role matrix: `server/src/lib/permissions.js`. The client reads `profile.perms` from `/me` and hides UI via `can('perm')`; the server is the authority.
   New in Phases 3-4: `quotes`, `agreements`, `contracts.manage` (owner only), `library.view` (all roles), `library.edit` (owner, front desk).
2. **Roles come from the database on every request**, never from the sign-in token.
3. **Audit log**: written by middleware before the response is sent (Vercel can freeze after responding). Secrets are redacted.
   Table is append-only. Labels/summaries: `server/src/lib/auditCore.js`. Actions by customers or guests (signing, quote submit,
   measurement submit, repeat request, event date) call `writeAudit` themselves, before responding.
4. **Two-step login** is enforced on every sign-in path; logic in `lib/mfa.js`.
5. **Business logic lives in pure modules with tests**: `costingCore`, `taxCore`, `purchasingCore`, `followupsCore`, `invoiceOptions`,
   and now `estimatorCore`, `timelineCore`, `policyCore`, `agreementCore`, `measureCore`, `repeatCore`, `moodCore`, `libraryCore`.
   `client/src/lib/purchasing.js` is a copy of `purchasingCore.js` (a test fails if they differ). The estimator is deliberately computed
   on the server only (no client copy) so the price table never reaches visitors. `measureCore.DEFAULT_FIELDS` must match the client's
   `MEASURE_FIELDS` keys (a test checks).
6. **Material cost reaches the ledger when fabric is used** (`confirm_order`), labour when a task is ticked off. Purchase-order payments are NOT posted to the ledger.
7. **Measurements are stored in cm**; inches are display only (and what a customer types on the self-measure page; the server converts).
8. **Messages to customers are sent by the studio itself** (WhatsApp/SMS deep links). No paid messaging services.
9. Payment is always collected in naira.
10. Zero new npm dependencies so far (QR, TOTP, signature pad, SHA-256 via `node:crypto` are all in-repo/built in).
11. **Agreements are a permanent record** (Phase 3): the snapshot is frozen and SHA-256 fingerprinted when sent; a DB trigger forbids
    editing it, reopening a closed agreement, or deleting any agreement. There is no delete route. Changing a price withdraws a *pending*
    quote and warns about an *agreed* one. State changes use **conditional updates** (`... where status = 'pending'`) rather than new SQL functions.
12. **Settings saved by the owner are sanitised** (`cleanConfig` / `cleanPolicy`) so a typo cannot break estimates or the timeline.
13. **Deposit % has one source**: Settings → Quotes & contracts → policy. The same numbers print in the contract and drive the suggested refund (`policyCore`).
14. New columns/tables are guarded with `lib/schema.js` (`hasV7()`, `hasV8()`, `ready()`), so an un-run migration never breaks customer pages.

## 4. Commands
- `npm run install:all`, `npm run dev`, `npm test` (server tests: **126** at the end of Phase 4).
- Visual/interaction QA harness (dev tool, Playwright + mocked API): see `scripts/qa/README.txt`. Extend `qa.py` mocks when adding endpoints.
- Env variables: see `server/.env.example` and the README table. Never put real `.env` files in a zip.

## 5. Known caveats (be honest about these)
- **Nothing has been run against the live Supabase from the build environment.** Untested there: `receive_po`, `pay_po`, `record_payment`
  (earlier phases) and, new, the `agreements_guard` trigger and every conditional update. Run each `check_migration_*.sql` and try one
  real quote → accept → deposit → contract → confirm flow with a test customer before relying on it.
- The server was only exercised by unit tests, by booting the Express app, and by probing endpoints without credentials (all 401/404/503 as expected).
- **Estimator prices are placeholders**; the estimator ships off and hidden until the owner ticks "I have checked these prices".
- **The starter contract is a draft, not legal advice.** Have a lawyer review it. Nigerian law generally accepts electronic signatures
  but that is not verified here. Typed-name signing is a simple e-signature, not a qualified one.
- Signing needs a signed-in customer account. Walk-in customers (no login) are handled by staff pressing **Record**, which is labelled as recorded by the studio.
- Tax/VAT figures are estimates, not tax advice. Gift cards are excluded from VAT until redeemed (assumption to confirm with the accountant).
- Invoice translations exist for en/fr/es/pt only.
- The client JS bundle is ~700 KB (one chunk). Code-splitting would help on slow phones; not done yet.
- Old files from earlier versions may linger when unzipping over a project: see `CLEANUP.txt`.
- Guests cannot upload inspiration photos on the quote form (uploads need sign-in); the form says so and suggests WhatsApp.

## 6. Roadmap: 21 of 28 agreed features done

### Done
1 roles, 2 audit log, 3 two-step login, 5 Follow-ups, 6 abandoned-request nudges, 7 fitting self-reschedule, 8 reviews, 9 costing and profit,
10 receipt photos, 11 tax/VAT, 12 vendors/POs/reorder, 13 multi-currency + language invoices,
14 online quote requests + estimator, 15 client approvals, 16 contracts and e-signature, 17 event countdown,
19 measurement requests, 20 repeat/alteration shortcuts, 21 moodboard, 22 pattern & design library.

### Left, in build order
**Phase 5: Production floor**
- 23 Workload calendar by person (who is overloaded this week; uses existing team assignments and the new `event_date`/timeline at-risk data).
- 24 Quality-check checklist before "Ready".
- 25 Delivery and dispatch tracking (pickup vs courier, tracking note the client can see).

**Phase 6: Gift cards end to end**
- 18 Scheduled delivery, design choices, balance checks (basic gift cards already exist).

**Phase 7: Reach and safety**
- 26 Installable app (PWA) with push notifications (push needs HTTPS; iPhone only after "Add to Home Screen").
- 28 Analytics: where enquiries come from (`quote_requests.source` is already captured), which products convert.
- 4 Backups and data export (our own scheduled export; Supabase backups depend on the plan). A safety item: consider doing it first.

**Phase 8: Search and polish**
- 27 SEO pages and blog (for searches like "Abuja bridal designer"). Also consider code-splitting the client bundle.

### Not planned (decided to skip for now)
A business bank wallet, multiple branches, loyalty tiers, paid SMS/WhatsApp services. Paystack dedicated virtual accounts is optional.

## 7. Starter message for the new chat
> I'm continuing the Ella's Couture project. I've attached the latest project zip (`ellas-couture-phase4.zip`) and `HANDOFF.md`.
> Please read `HANDOFF.md` and the README first, then build **Phase 5**: workload calendar by person, quality-check checklist before
> "Ready", and delivery/dispatch tracking. Follow the rules in section 3 of the handoff (permission table, audit log, pure tested logic,
> tests must pass, check the UI visually). Start by proposing the data model and a short plan.
