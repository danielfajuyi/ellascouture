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
| `CRON_SECRET` | you make it up | long random string. Vercel sends it to the daily reminder job automatically |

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
