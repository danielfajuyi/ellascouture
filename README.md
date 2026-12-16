# Ella’s Couture

React (Vite) site · Node.js (Express) API · Supabase (database + accounts) · Cloudinary (images) · Paystack (payments)

```
client/   React site: public pages, client dashboard, and the separate /admin area
server/   Express API. The only place that holds secret keys
api/      Vercel entry point that serves the API (api/index.js)
```

Local development: `npm run install:all`, then `npm run dev` (site on :5173, API on :4000).

---

## What’s new: “The Atelier” redesign

One design system across the website, the client dashboard and the studio admin: ink, ivory and gold, Bodoni numerals, tape-measure rulers, running-stitch dividers and **stage buttons sewn on a thread**. Light and dark modes, mobile-first (floating dock on phones, rail on desktop).

**Studio admin** (`/admin`)
- **Dashboard**: income-period chips, collected / net / outstanding / active / due-this-week, 6-month revenue chart, production pipeline, today’s agenda, low stock, birthdays, set-up checklist.
- **Orders**: Cards, drag-and-drop **Board** (with Undo), and Table views; create orders for walk-ins; line items; **record cash / transfer / POS payments**; assign to team; rush flag; timeline; materials deduction; fitting-media vault; archive.
- **Customers**: CRM with tags and birthdays, walk-in customers, import from phone contacts (where the browser supports it), full profile page.
- **Measurements**: interactive **body map**, inches or cm (stored in cm), version history with deltas, share via WhatsApp, inspiration photos, custom measurement fields.
- **Schedule**: month calendar of appointments, delivery deadlines and tasks.
- **Invoices**: every priced order has one; branded, shareable **public link** (`/invoice/<token>`), WhatsApp share, print to PDF.
- **Finance**: revenue statistics, ledger, payments, CSV export. **Team**: members, workload, tasks. **Inventory**, **Products**, **Inbox** (enquiries, gift cards, SMS/WhatsApp).
- **Settings**: business and invoice setup (logo, bank details, prefix), units, reminders, **website content** (hero, story, gallery, announcement), appearance.
- **⌘K / Ctrl K** command palette, alerts bell, optional sound feedback.

**Client dashboard** (`/dashboard`, “My Atelier”): live order progress (ring + thread), pay in full or in parts, gift-card redemption, invoices and receipts, appointments with add-to-calendar, measurements on the body map, fitting-media vault, in-app updates, preferences.

**Website**: refreshed navigation and hero, journey section, generative placeholders until photos are added, footer/contact/about/gallery driven by Settings, WhatsApp button, editorial sign-in.

## Phase 0 + 1: roles, audit log, two-step login, Follow-ups

**Roles** (Settings, Team access): *Owner* does everything. *Front desk* handles customers, orders, payments, invoices, appointments and follow-ups, but cannot see income or profit, change settings, or delete things. *Tailor* sees only orders assigned to them (design, measurements, stage, photos), with no prices, payments or customer phone numbers. Existing admins stay owners, and the `.env` admin is always an owner. The rules live in one table, `server/src/lib/rules.js`; an endpoint with no rule is owner-only, and `npm test` fails if a route is added without one.

**Activity log** (owner, `/admin/activity`): every change, who made it, when, from which IP, and the before/after values. It is written before the response is sent and cannot be edited or deleted (enforced in the database). Passwords, tokens and codes are never stored in it.

**Two-step verification** (Settings, Security): standard authenticator-app codes (Google Authenticator, Authy, 1Password…), 8 one-time backup codes, lock-out after 5 wrong codes, and no code can be used twice. It is enforced on every way of signing in (admin page, customer page, Google). An owner can require it for everyone. Sessions that passed two-step last `MFA_SESSION_HOURS` (default 72).

**Follow-ups** (`/admin/followups`): a daily list of messages worth sending: overdue and upcoming balances, finished pieces, deliveries, fittings, moved fittings, birthdays, unanswered quotes, unfinished payments and thank-yous. Each one has the message written for you; tap *WhatsApp* or *SMS* to open it on your own phone with the text filled in, send it, then tap *Yes, sent*. No paid service. Edit the wording in Settings, Messages, and switch types on or off in Settings, Follow-ups.

**Customers can move their own fittings** (up to twice, not within 12 hours of the start); the studio gets a "moved" follow-up to confirm the new time. Staff can move appointments from the Schedule.

### Things that behave differently now
- People who join with the **invite code** become **front desk**, not owner (set `ADMIN_INVITE_ROLE` to change). Only an owner can promote them.
- A removed team member loses access immediately: the role is read from the database on every request, not from the sign-in token.
- An admin with two-step on can no longer be signed in with just a Supabase session. They must use the studio sign-in.
- Google sign-in now checks the token was issued for your app and the email is verified.

### Phase 0+1 upgrade steps
1. Unzip over your project. **Delete the old files** listed in `CLEANUP.txt` (unzipping never removes files, so they linger).
2. Run **`server/supabase/migration_v5.sql`** in Supabase (after v4), then **`check_migration_v5.sql`**: every row should say `true`.
3. Add the new optional variables from `server/.env.example` if you want to change defaults.
4. `npm test` runs the server's 41 tests (permissions, audit log, two-step, follow-up rules).
5. Sign in, open **Settings, Security**, and turn on two-step for yourself. Then add your team under **Team access**.
6. **Lost phone?** Use a backup code. If those are gone too, run `delete from public.admin_mfa where user_id = '<id>';` in the SQL editor.

## Phase 2: reviews, costing, receipts, tax report, purchasing, invoice options

**Reviews** — after an order is marked *completed*, a "review request" appears on Follow-ups 2–30 days later (toggle it off in Settings, Follow-ups). The customer's private link (`/review/<token>`) lets them rate 1–5 stars and choose whether it may be shown publicly. Approve reviews at `/admin/reviews`; approved + consented reviews appear on the website at `/reviews` and as a strip on the homepage.

**Production costing & profit** (`/admin/finance`, Profitability tab, and the Profit tab on any order): materials used (booked when you confirm an order) and labour (booked when a task is ticked off) already reach the ledger — this is a report over that, plus anywhere to add one-off costs like outsourced embroidery. Set your target margin; orders below it are flagged. Margin is measured on the price *without* VAT, since VAT isn't the studio's money.

**Expense receipt photos** — every expense in Finance, Ledger can carry a photo (camera or gallery). The Tax & VAT report lists larger expenses missing one.

**Tax & VAT report** (`/admin/finance`, Tax & VAT tab) — month-by-month sales, output VAT, input VAT (from receipts you've logged), and an estimated VAT payable, for your accountant. Print to PDF or export CSV. Figures are **estimates from what you've recorded** — not a filing, and not tax advice.

**Fabric & vendor management** (`/admin/purchasing`) — suppliers, purchase orders with a weighted-average cost on receipt, part-deliveries, supplier payments (tracked separately from the ledger, so fabric cost is never counted twice), and a **Reorder** button that turns low stock into draft purchase orders grouped by supplier.

**Multi-currency & multi-language invoices** — on an order's invoice, pick a reference currency (shown alongside the naira amount at a rate you set or pull live) and a language (English, Français, Español, Português) for the printed wording. Payment is always collected in naira.

### Phase 2 upgrade steps
1. Run **`server/supabase/migration_v6.sql`** in Supabase (after v5), then **`check_migration_v6.sql`** — every row should say `true`.
2. `npm test` — the server's tests now include costing, tax, and purchasing math (57 total).
3. In **Settings → Finance**, set your receipt threshold. In **Settings → Follow-ups**, review requests are on by default.
4. Add your suppliers under **Purchasing → Suppliers** before using Reorder.

## Phase 3: quotes, approvals, contracts, event countdown

**Online quote requests** (`/quote`) — a five-step form (piece, event, about you, inspiration, review). Once a visitor gives contact details a *draft* is saved on the server, so the studio can follow up if it is never finished (Follow-ups, "Unfinished quote requests") and the visitor can resume from a link. A **price estimator** turns silhouette + fabric + occasion + sleeves + extras into a *range*. Prices live in **Settings → Quotes & contracts**; the estimator ships **switched off with placeholder prices** and stays hidden until the owner ticks "I have checked these prices". Visitors only ever see the range, never the price table. Staff work requests at **/admin/quotes**: WhatsApp the person, or *Create order* (optionally with a price, which sends the quote for approval).

**Approvals** — the studio sends a *quote*, a *design sign-off* or a *contract* from an order's **Agreements** tab. The customer responds from their dashboard (agree, ask for changes, decline). What they agreed to is frozen when it is sent and fingerprinted (SHA-256), so it can be proved unchanged; the database refuses edits and deletes. If the order's price changes later, a waiting quote is withdrawn and the studio is warned if something was already agreed. A quote the customer accepts leads to a **Pay deposit** button (deposit % is set in Settings; payment is always in naira).

**Contracts & e-signature** — bridal orders are flagged "needs a signed contract" automatically; production can't be confirmed until it is signed (an owner can override, with a logged reason). Signing needs a signed-in customer account (two-step protected), a tick box and their typed name; a drawn signature is optional. Customers without an account (walk-ins) agree in person or on paper and the studio presses **Record**; those are labelled "Recorded by the studio", never as an online signature. The deposit and cancellation clause is generated from the same numbers used to suggest a refund. **Have a lawyer review the starter contract wording** before real use.

**Event countdown** — customers (or staff) add an event date; the app works backwards to *measurements in → book and pay deposit → first fitting → final fitting → ready → event* using the lead times in Settings, and says plainly when the date is on track, tight, needs rush, or is too soon. Staff can adjust individual dates. Follow-ups flags orders whose booking window is closing.

### Phase 3 upgrade steps
1. Run **`server/supabase/migration_v7.sql`** in Supabase (after v6), then **`check_migration_v7.sql`**, every row should say `true`.
2. In **Settings → Quotes & contracts**: set your real estimator prices, the deposit and cancellation policy, and your lead times. Read the starter contract and have it reviewed.
3. Until the migration is run the app keeps working for customers; the new screens say what to run.

## Phase 4: measurements and design

**Digital measurement requests** — on a customer's Measurements tab, **Send a link**. They open a private page (no account needed), pick inches or cm, and enter their measurements with a how-to under every box. Obvious slips (wrong unit, extra digit) are caught, odd combinations (waist larger than hips) are flagged for the fitting. Stored in cm like everything else and marked **Self-measured · check at fitting** until staff press *Mark as checked*. A link works once, for 30 days; sending another switches the old one off; an unanswered link triggers a reminder on Follow-ups.

**Repeat and alteration shortcuts** — on a delivered order the customer sees *Order this again* and *Request an alteration*. Two taps create a new request with the same items and their freshest saved measurements (flagged if 6+ months old); the studio prices it. Tapping twice returns the same request.

**Moodboard** — every order has a shared board. The customer and the studio pin photos with a note and comment on pins (customer dashboard and the order's **Design** tab). Tailors can view and comment on their own assigned orders.

**Pattern & design library** (`/admin/library`) — reusable patterns, sketches, swatches and notes with tags, fabric, notes and photos; search, filter, archive (never delete). On an order's **Design** tab: attach items, get suggestions matched to the order's silhouette/fabric/occasion, or *Save this design to the library* from a finished order. Everyone can read it; owner and front desk edit it.

### Phase 4 upgrade steps
1. Run **`server/supabase/migration_v8.sql`** (after v7), then **`check_migration_v8.sql`**.
2. `npm test` — 126 server tests.

## Phase 7: backups, analytics, installable app

**Backups and data export** (Settings → Backups, owner only) — *Back up now* saves a ZIP of every business table (customers, orders, payments, measurements, agreements, inventory, settings, audit log…) as spreadsheets (CSV) plus exact data files (JSON), with a manifest of row counts and SHA-256 checksums. Files go to a **private** Supabase Storage bucket named `backups` (the migration creates it). A backup also runs automatically every Sunday (`/api/cron/backup`, same `CRON_SECRET` as the reminders), the newest 8 are kept, and the dashboard shows a red alert if there is none or the last one is over 10 days old. *Check it's intact* re-reads a stored file and verifies every checksum; you can also verify a file you downloaded with `node scripts/verify-backup.mjs yourfile.zip`. Left out on purpose: two-step login secrets, device notification keys, private link tokens. Spreadsheet text starting with `= + - @` is prefixed with `'` so opening a backup in Excel can never run a formula. On a customer's page, **Export data** downloads everything held about that one person (for when they ask); it is recorded in the activity log. **This is a copy of your data, not a one-click restore**; for restoring a whole database use Supabase's own backups (their plan decides how far back). Download a copy now and then and keep it somewhere that is not this system.

**Analytics** (`/admin/analytics`, owner only) — enquiries (submitted quote requests + bookings + contact messages), the quote journey (started → sent → quoted → paid a deposit), where enquiries come from, which products and designs bring in paid orders, and what people *ask for* versus what they *order*. It counts your own records; **there is no tracking script and no third-party service**. A visitor's first source (a `?utm_source=` link, or the website that sent them) is remembered in their own browser for 90 days and attached, as one short label like `instagram`, to the quote request, booking, message or order they make. To measure a campaign, share links such as `https://yoursite.com/?utm_source=instagram` (use `whatsapp`, `tiktok`, `facebook`, `email`…). Orders you create yourself have no source and show as "Not recorded". Consider mentioning this in your privacy policy.

**Installable app and push notifications** — the site is installable (manifest, icons, offline page, service worker). Customers see *Install the app* on their dashboard (iPhone: Share → Add to Home Screen). Everything from `/api` always goes to the network and is never cached. **Notifications** are opt-in per device (Profile for customers, *My account* for staff, reached by clicking your name at the bottom of the left menu). Every existing customer notification (order updates, quotes, agreements, moodboard comments) now also arrives as a push; staff get pushes for new quote requests, signed/declined agreements, measurements received and payments. Push is built in-repo with no dependencies (VAPID signing + RFC 8291 encryption, checked against the RFC's published test vector). Push needs HTTPS, and on iPhone only works after the app is added to the Home Screen (iOS 16.4+). The server will only ever send to the genuine browser push services (Google, Mozilla, Apple, Microsoft).

### Phase 7 upgrade steps
1. Run **`server/supabase/migration_v9.sql`** (after v8) then **`check_migration_v9.sql`**. If the "private backups bucket" row says false, create a **private** bucket named `backups` in Supabase → Storage.
2. For notifications: run `node scripts/gen-vapid.mjs`, add the three `VAPID_*` lines to the server environment (Vercel → Environment Variables), redeploy. Without them notifications simply stay off.
3. Make your first backup from Settings → Backups and download it.
4. `npm test` — 166 server tests.
5. The app icons in `client/public/icons/` are a generated "E" monogram; replace them with your real logo (same file names, 192/512 px, plus a maskable 512) when you have a high-resolution version.

### Upgrade steps (do these in order)
1. Unzip over your project folder. `.env` files are not in this zip, so yours stay untouched.
2. Run **`server/supabase/migration_v4.sql`** once in Supabase (SQL Editor). It is safe to re-run. The admin dashboard shows a banner until it has been run.
3. `npm run install:all` (no new packages were added).
4. Sign in to `/admin`, open **Settings**, and fill in Business, Invoices (bank details) and Website. The public site updates from there.

> **Security note:** the project zip you shared contained real `.env` files (Supabase service-role key, admin password, Paystack and Cloudinary secrets). If that zip was sent anywhere or committed, rotate those keys.

> **Heads-up:** your `schema.sql` did not define the `apply_payment` function the API calls after a Paystack charge. `migration_v4.sql` creates it only if it doesn’t already exist.

---

## 1. Updating from the previous version

1. Unzip over your project folder. `.env` files are not in the zip, so yours stay untouched.
2. Run **`server/supabase/migration_v3.sql`** once in Supabase (SQL Editor). It adds appointment reminders and gift card redemption.
3. Add the new variables from `server/.env.example` to your `server/.env`. The important new one is **`JWT_SECRET`**.
4. In `client/`, you can delete `node_modules/@supabase` (the site no longer talks to Supabase directly). Run `npm run install:all`.

---

## 2. Deploy on Vercel (one project, site + API together)

1. Push the project to GitHub (without `.env` files; `.gitignore` already excludes them).
2. Run `npm install` in the project root once and commit the updated `package-lock.json` (the API's packages are now listed at the root).
3. On vercel.com choose **Add New > Project**, import the repository, and leave **Root Directory** as `./`.
   `vercel.json` sets everything else (build command, output folder, API routing, daily reminder job).
   If Vercel offers a Framework Preset, choose **Other**.
4. Under **Environment Variables**, add everything from section 3 (Production, and Preview if you want to test there). Click **Deploy**.
5. Your site gets an address like `https://your-project.vercel.app`. Set **`CLIENT_URL`** to that address (or your custom domain), then **Redeploy** so the new value is used.
6. Finish the connections in section 4 (Supabase, Google, Paystack).
7. Optional: **Settings > Domains** to add your own domain, then update `CLIENT_URL` and the Supabase/Paystack URLs below to use it.

The site and API share one address, so there is no CORS setup and `VITE_API_URL` is not needed.

---

## 3. Environment variables

Set these in Vercel (Settings > Environment Variables) or in `server/.env` locally. Never put secrets in the `client/` folder.

| Variable | Where to get it | Notes |
|---|---|---|
| `CLIENT_URL` | your site address | `https://your-domain.com`. Used for Paystack and sign-in redirects |
| `SUPABASE_URL` | Supabase > Project Settings > API | |
| `SUPABASE_SERVICE_ROLE_KEY` | same page, “service_role” | secret |
| `SUPABASE_ANON_KEY` | same page, “anon public” | optional |
| **`JWT_SECRET`** | you make it up | long random string. Required in production. It signs the default-admin session |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | you choose | default admin sign-in at `/admin/login`. Use a strong password |
| `ADMIN_INVITE_CODE` | you make it up | staff create admin accounts at `/admin/signup` with it |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloudinary > Dashboard | |
| `PAYSTACK_SECRET_KEY` | Paystack > Settings > API Keys & Webhooks | `sk_test_...` to test, `sk_live_...` when live |
| `BOOKING_SLOTS`, `GIFT_MIN_NGN`, `GIFT_MAX_NGN` | you choose | |
| `BUSINESS_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_TAX_ID` | you | printed on receipts |
| `VAT_ENABLED`, `VAT_RATE_PERCENT` | you | `true` shows VAT included on receipts and in Finance. Confirm with your accountant |
| `AUTO_NOTIFY` | `off`, `sms` or `whatsapp` | turns on automatic stage alerts and reminders |
| `TERMII_API_KEY`, `TERMII_SENDER_ID` | termii.com | SMS |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_STAGE_TEMPLATE`, `WHATSAPP_REMINDER_TEMPLATE` | Meta WhatsApp Cloud API | WhatsApp needs approved templates |
| `CRON_SECRET` | you make it up | long random string. Vercel sends it to the daily reminder job and the weekly backup automatically |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `node scripts/gen-vapid.mjs` | optional: switches on push notifications. Keep the private key secret |

After changing a variable on Vercel, redeploy.

---

## 4. Connect the services

### Supabase (Authentication > URL Configuration)
- **Site URL**: your site address (`https://your-domain.com`).
- **Redirect URLs**: add `https://your-domain.com/**` and, for local work, `http://localhost:5173/**`.

### Google sign-in
1. Google Cloud Console > OAuth consent screen (External), then Credentials > **Create OAuth client ID** > Web application.
2. **Authorized redirect URI**: `https://<your-project-ref>.supabase.co/auth/v1/callback` (Supabase > Authentication > Providers > Google shows it).
3. Paste the Client ID and secret into Supabase > Authentication > Providers > **Google**, enable it, save.
The flow is: “Continue with Google” > `/api/auth/google` > Supabase and Google > `/auth/callback` > dashboard.

### Paystack
1. Test mode first. Put the **Test Secret Key** in `PAYSTACK_SECRET_KEY`.
2. **Webhook URL** (Settings > API Keys & Webhooks): `https://your-domain.com/api/payments/webhook`.
   Payments are also confirmed when the client returns to the site, so the webhook is a safety net.
3. Going live: finish Paystack’s business verification, put the **Live Secret Key** in Vercel, set the Live webhook URL, redeploy.

### Daily reminders (optional)
Set `AUTO_NOTIFY`, the SMS or WhatsApp keys, and `CRON_SECRET`. The job in `vercel.json` runs every day at 07:00 UTC (08:00 in Nigeria) and messages clients who have an appointment the next day.

---

## 5. Sign-in: how it works now

- **Clients**: sign up or sign in on `/login` with email and password, or **Continue with Google**. Sessions renew automatically (no sudden sign-outs after an hour). **Forgot password** emails a reset link.
- **Admins**: use `/admin/login` (own sign-in, separate dashboard). Three ways in: the default admin from `ADMIN_EMAIL`/`ADMIN_PASSWORD`, an account created at `/admin/signup` with the invite code, or an existing account that claims admin access with the code.
- The `ADMIN_EMAIL` address cannot be registered as a normal account.
- To remove someone’s admin access: `update profiles set role = 'client' where id = '<user id>';`

## 6. Admin screens
Overview · Orders (quotes, stages, confirm and deduct materials, fitting media, optional client alert) · Products (with bill of materials) · Inventory · Tasks · Finance (with VAT estimate) · Inbox (appointments, messages, gift cards) · Messages (SMS/WhatsApp).

## 7. Notes
- Receipts are printable pages: use “Print / Save as PDF” in the browser.
- Gift card balances can be applied to orders from the client dashboard. Gift card sales count as income when sold.
- Currency rates come from open.er-api.com and are cached for 6 hours. Payments are always charged in NGN.
- Rate limiting is per server instance on Vercel, so treat it as a basic safeguard.
- New accounts are not email-verified (they can sign in immediately). If you want verification, it needs your own email sender set up in Supabase.

## 8. Still to do
- Real photos, address, WhatsApp number, brand story and options (fabrics, silhouettes, booking slots).
- Branded PDF invoices generated on the server (receipts use the browser’s Save as PDF).
- International card payments (needs Paystack to enable USD/other currencies on your account).
