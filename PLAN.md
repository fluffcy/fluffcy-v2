# Fluffcy v2 — Build Plan

Replace the Sharetribe marketplace at fluffcy.com with our own app, built alongside it in December and switched over before the January renewal.

**Status: APPROVED 2026-12-05.** Progress: M1 ✅ · M2 ✅ · M3 ✅ (2026-12-07) · M4 ✅ (2026-12-07) · M5 ✅ (2026-12-07; the daily unread-messages email ships with M6, when the Brevo API key is added) · M6 ✅ (2026-12-08, Stripe test mode) · M7 ✅ (2026-12-08) · M8 ✅ (2026-12-08) · M9 ✅ (2026-12-08; test import: 45 users, 7 listings, 11 photos — re-run on production at launch) · next: M10 launch. Answers to the questions are recorded in section 9.

---

## 0. Ground rules

- All work lives in `~/fluffcy-v2`. The live Sharetribe marketplace is never changed — the only contact with it is the read-only migration script at the end (Integration API, `GET` requests only).
- No secrets in git. Keys live in `.env.local` (dev) and in Render's environment settings (production). `.env*` is gitignored from the first commit; only `.env.example` (names, no values) is committed. You paste the keys yourself.
- Everything runs in **test mode** (Stripe test keys, a separate dev Supabase project) until the launch milestone.
- English first, but every UI string goes through a translation file from day one, so Greek and Russian are a matter of adding `el.json` / `ru.json`.

## 1. Stack

| Part | Choice | Notes |
|---|---|---|
| App | Next.js (App Router, TypeScript), Tailwind | Server actions + route handlers; no separate backend |
| Auth | Supabase Auth | Email + password, email verification, password reset |
| Database | Supabase Postgres | Row-Level Security (RLS) on every table |
| Files | Supabase Storage | `listing-photos` (public), `id-documents` (private, admin-only) |
| Payments | Stripe Connect, Express accounts, EUR | Checkout for paying, Express onboarding for carers |
| Email | Brevo | SMTP for Supabase auth emails + API for transactional emails |
| Maps | Leaflet + OpenStreetMap tiles | Address search via Nominatim limited to `countrycodes=cy` |
| i18n | Next.js built-in pattern (`app/[lang]` + JSON dictionaries) | English at `/`, later `/el/...` and `/ru/...` |
| Hosting | Render (web service) | Deploys from a GitHub repo |
| Scheduled jobs | Supabase `pg_cron` + `pg_net` calling a protected `/api/cron/*` route | Free; no extra Render cron service needed |
| Brand | navy `#1B3A4B`, mint `#7EC8A0`, cream `#F7EFE4` | Set as Tailwind theme colours |

## 2. Key decisions (please confirm or change)

1. **Payment flow.** Owner requests dates → carer accepts → owner gets a "Pay now" button (Stripe Checkout) → booking is confirmed only once paid. Unpaid accepted bookings expire after **48 h**; unanswered requests expire after **72 h**.
   *(Alternative: Sharetribe-style "card authorised at request, charged on accept". Smoother for the owner but more complex and card holds expire after 7 days. I recommend pay-after-accept.)*
2. **Where the money sits.** "Separate charges and transfers": the owner's payment lands in the Fluffcy Stripe balance, and the carer's share is transferred to their Express account **24 h after the booking ends** (automatic job), unless you've flagged/cancelled it. This gives you a window to handle complaints and refunds manually, like Sharetribe does.
3. **Fees.** Owner pays `price + 7% service fee`. Carer commission `0%`. Both stored in a `settings` table (editable in admin later) and snapshotted onto each booking so changing them never alters past bookings. Stripe's own processing fees come out of Fluffcy's 7%.
4. **One service type per listing.** A carer who walks dogs *and* boards creates two listings (same as Sharetribe). Vets only see "Vet services"; carers never see it.
5. **Pricing units** per service type:
   - Pet sitting — per visit · Dog walking — per walk · Grooming — per session · Boarding — per night · Pet taxi/relocation — per trip · Vet services — per consultation
   - Boarding: owner picks a date range, quantity = nights. Others: owner picks date(s) + quantity.
6. **ID document** belongs to the *user* (uploaded once, during their first listing), not to each listing. Only admins can view it, via short-lived signed links.
7. **Location privacy.** Exact address is stored privately; the public map shows an approximate pin (rounded ~500 m) plus the area/town name.
8. **Reviews both ways** (owner → carer and carer → owner), within 14 days of a completed booking. Only owner → carer reviews show on listings.
9. **Admin** is a flag on a user (`is_admin`), not a fourth account type. You'll be the first admin.
10. **Pet profiles.** Owners add their pets (name, type, breed, age, size/weight, notes such as medication or temperament, photo). When requesting a booking the owner ticks which pets it's for; the carer sees them on the request.
11. **Vets choose per listing** how they take bookings: *"Booking with online payment"* (same flow as carers, needs Stripe) or *"Enquiries only"* (owners send a message, no online payment; vets don't need Stripe).
12. **Availability calendars.** Each listing has a calendar. Carers/vets set a default (e.g. available every day, or chosen weekdays) and then block or open specific dates. Paid bookings block their dates automatically (for boarding/sitting; walkers/groomers can set how many bookings per day). Owners only see and pick available dates.
13. **"Unread messages" email is ON**: at most once a day, only when a message has been unread for 12 h.

## 3. Database tables

All tables have `id uuid`, `created_at`, `updated_at` unless noted. RLS on everything; admin actions go through server code using the service-role key.

**profiles** — one per login (`id` = Supabase auth user id)
`role` (owner | carer | vet), `is_admin`, `full_name`, `phone`, `avatar_url`, `locale` (en/el/ru), `stripe_account_id`, `stripe_charges_enabled`, `stripe_payouts_enabled`, `suspended_at`, `sharetribe_user_id` (for migration)

**service_types** — fixed list
`code` (pet_sitting, dog_walking, grooming, boarding, pet_taxi, vet_services), `audience` (carer | vet), `price_unit` (visit | walk | session | night | trip | consultation), `sort_order`. Names come from translation files.

**listings**
`provider_id → profiles`, `service_type`, `title`, `description`, `price_cents`, `currency` (EUR), `qualifications` (text), `area` (town/district), `address_private`, `lat`, `lng`, `lat_public`, `lng_public`, `status` (draft | pending_review | published | rejected | closed), `rejection_reason`, `submitted_at`, `reviewed_at`, `reviewed_by`, `sharetribe_listing_id`

*(also on listings: `booking_mode` (request_and_pay | enquiry_only — enquiry_only only offered to vets), `default_weekdays` (which weekdays are open by default), `daily_capacity` (how many bookings per day, default 1))*

**listing_availability** — exceptions to the default
`listing_id`, `date`, `status` (open | blocked), `capacity` (optional override)

**pets**
`owner_id`, `name`, `species` (dog | cat | bird | rabbit | other), `breed`, `birth_year`, `size` (small | medium | large), `notes`, `photo_path`

**booking_pets**
`booking_id`, `pet_id` — which pets a booking is for

**listing_photos**
`listing_id`, `storage_path`, `position`

**id_documents**
`user_id`, `storage_path` (private bucket), `status` (submitted | verified | rejected), `reviewed_by`, `reviewed_at`

**conversations**
`owner_id`, `provider_id`, `listing_id`, `last_message_at` — one thread per owner + listing; bookings attach to it

**messages**
`conversation_id`, `sender_id`, `body`, `kind` (text | system — e.g. "Booking accepted")

**conversation_reads**
`conversation_id`, `user_id`, `last_read_at` → drives unread badges

**bookings**
`listing_id`, `owner_id`, `provider_id`, `conversation_id`, `start_date`, `end_date`, `quantity`, `unit_price_cents`, `subtotal_cents`, `service_fee_pct`, `service_fee_cents`, `commission_pct`, `commission_cents`, `total_cents`, `payout_cents`, `currency`, `note`,
`status` (requested | declined | expired | accepted | paid | cancelled | completed | refunded),
`accepted_at`, `paid_at`, `cancelled_at`, `cancelled_by`, `completed_at`,
`stripe_checkout_session_id`, `stripe_payment_intent_id`, `stripe_transfer_id`, `payout_status` (pending | held | transferred | reversed)

**refunds**
`booking_id`, `amount_cents`, `reason`, `stripe_refund_id`, `created_by` (admin)

**reviews**
`booking_id`, `author_id`, `subject_id`, `listing_id`, `direction` (owner_to_provider | provider_to_owner), `rating` 1–5, `body` — unique per (booking, author)

**email_log**
`user_id`, `kind` (e.g. listing_reminder_2d), `sent_at` — prevents duplicate reminders

**stripe_events**
`stripe_event_id` (unique), `type`, `processed_at` — makes webhooks safe to receive twice

**settings**
`key`, `value` — `service_fee_pct = 7`, `commission_pct = 0`, expiry hours, etc.

**admin_audit_log**
`admin_id`, `action`, `target_type`, `target_id`, `details` — who approved/refunded/suspended what

## 4. Pages

**Public**
- `/` Home — hero, search box (service + area), featured listings, how it works teaser
- `/search` — list + Leaflet map, filters: service type, area/location radius, price min/max
- `/listings/[id]` — photos, description, qualifications, price, approximate map, reviews, "Request booking" / "Message"
- `/providers/[id]` — public profile with their listings and reviews
- `/about`, `/how-it-works`, `/terms`, `/privacy` — your texts (stored as translatable Markdown files)

**Auth**
- `/signup` — name, phone, email, password, account type (Pet owner / Pet carer / Vet or clinic), accept terms
- `/login`, `/forgot-password`, `/reset-password`, `/auth/confirm` (email verification landing)
- After verification: carers & vets → `/dashboard/listings/new`; owners → `/search`

**Logged-in (all users)**
- `/inbox` — conversations with unread badges (badge also in the header)
- `/inbox/[conversationId]` — messages + booking card with actions (accept/decline/pay/cancel/review)
- `/bookings` — my bookings (as owner and/or as provider)
- `/account` — profile, photo, phone, language, password

**Carers & vets**
- `/dashboard` — overview: listing status, pending requests, Stripe status banner
- `/dashboard/listings` and `/dashboard/listings/new`, `/dashboard/listings/[id]/edit` — multi-step form: service → details & price → photos → location → qualifications & ID → submit for review
- `/dashboard/payouts` — "Connect Stripe" (Express onboarding) / status / link to Stripe Express dashboard

**Admin (`/admin`, admins only)**
- `/admin` — counts: listings awaiting approval, new users, bookings needing attention
- `/admin/listings` — approval queue: approve / reject with reason; view all listings
- `/admin/users` — search, view profile, suspend/unsuspend, make admin
- `/admin/id-documents` — view (signed link), mark verified/rejected
- `/admin/bookings` — all bookings, filter by status; actions: cancel, full/partial refund, hold or release payout
- `/admin/settings` — fees and timings

## 5. Emails (only the necessary ones)

Everything else is shown on the site (inbox, badges, dashboard banners).

| Email | To | Sent by |
|---|---|---|
| Verify your email | new user | Supabase via Brevo SMTP |
| Reset password | user | Supabase via Brevo SMTP |
| New booking request | carer | App via Brevo API |
| Request accepted — pay now | owner | App |
| Booking confirmed (paid) | owner + carer | App |
| Request declined / expired | owner | App |
| Listing approved / needs changes | carer | App |
| "Create your listing" reminder at 2 days and 5 days | carers/vets with no submitted listing | Daily cron |
| "You have unread messages" — max once/day, only if unread > 12 h | anyone | Daily cron — **on** |

All templates use translation files so they follow the user's language.

## 6. Milestones (in order)

Each milestone ends with a deploy you can click through. Steps marked 🔑 are where I need something from you.

**M1 — Skeleton & deploy**
Next.js + Tailwind + brand colours, `next-intl`, header/footer, Home/About/How it works/Terms/Privacy (placeholder text), `.gitignore`, `.env.example`, git repo, Render deploy.
🔑 GitHub account (I'll create the repo locally; you create an empty private GitHub repo and connect Render to it). Render account.
✅ *You test:* open the Render URL, click through the static pages on phone and desktop.

**M2 — Accounts**
Supabase schema (profiles, pets), sign-up with name/phone/email/account type, email verification, login/logout, password reset, account page, "My pets" for owners, redirect carers/vets to "Create your listing", admin flag for you.
🔑 Supabase dev project: Project URL, anon key, service-role key. Brevo account: SMTP login + SMTP key (pasted into Supabase's SMTP settings — Supabase's built-in email is limited to a few per hour).
✅ *You test:* sign up as each account type, receive & click the verification email, carer lands on Create listing, reset password works.

**M3 — Listings + admin approval + ID documents**
Listing form (service types filtered by role; vets pick booking mode), photos upload, Cyprus address search + map pin, qualifications, ID upload to private bucket, availability calendar editor, submit for review, admin approval queue, admin ID viewer, listing page with availability shown.
🔑 Nothing new. (Your text for Terms/Privacy/About whenever ready.)
✅ *You test:* as a vet you only see Vet services; as a carer you never do. Submit a listing → it's invisible publicly → approve it in /admin → it appears. Open an ID doc as admin; confirm a non-admin gets "access denied" on its link.

**M4 — Search & map**
`/search` with map + list, filters (service, area/radius, price), home-page search box, provider profile page.
🔑 None.
✅ *You test:* create a few listings in different towns, filter, pan the map.

**M5 — Messages**
Conversations, inbox, unread badge in header (live via Supabase Realtime), "Message" button on listings.
🔑 None.
✅ *You test:* owner messages carer in one browser, carer sees badge appear in another browser, replies.

**M6 — Bookings & Stripe Connect (test mode)**
Request booking with dates (only available dates selectable), pets, quantity and live price breakdown (incl. 7% fee), accept/decline, paid bookings block the calendar, enquiry-only vet listings, "Connect Stripe" for carers (required before accepting), Stripe Checkout payment, webhooks, expiry jobs, booking emails, payout transfer 24 h after end date.
🔑 Stripe **test** secret + publishable keys, Connect enabled with Express (in Stripe dashboard → Connect → settings, platform country Cyprus), webhook signing secret (I'll tell you the exact URL and events to add). Brevo API key. A cron secret (I'll generate a random value for you to paste).
✅ *You test:* carer tries to accept without Stripe → blocked → connects with Stripe test data → accepts → owner pays with test card `4242…` → both see "Confirmed" → after end date the transfer appears in Stripe test dashboard.

**M7 — Reviews & completion**
Bookings auto-complete after end date; both sides prompted (on-site) to review; ratings shown on listings and profiles.
✅ *You test:* finish a test booking, leave reviews both ways, see the stars on the listing.

**M8 — Admin panel complete + reminders**
Users list/suspend, all bookings, cancel + full/partial refund (with transfer reversal if already paid out), hold/release payout, settings page, audit log. 2-day/5-day listing reminder emails.
✅ *You test:* refund a test booking from /admin and see it in Stripe; backdate a test carer's sign-up and run the reminder job.

**M9 — Sharetribe import (read-only)**
Script `scripts/import-sharetribe.ts` that reads users and listings (incl. photos) from the Integration API and inserts them into the new DB. Dry-run mode first, prints a report, safe to re-run (matches on Sharetribe IDs).
🔑 Sharetribe **Integration API** client ID + client secret (Console → Build → Applications; create a new application — this doesn't change the marketplace).
Notes:
- Passwords **cannot** be exported. Imported users get a "Set your password for the new Fluffcy" email at launch (one-time, via Brevo).
- Sharetribe uses Stripe *Custom* accounts, which can't be turned into Express accounts — carers will reconnect Stripe once (2–3 min). Booking/transaction history is not migrated (can be added if you want an archive).
✅ *You test:* dry run against a dev database, compare counts with the Sharetribe Console.

**Domain plan.** fluffcy.com is registered and its DNS is managed at **Cloudflare**; today it points to Sharetribe (`www` → `proxy.mysharetribe.com`). Until launch the new site lives at `https://fluffcy.onrender.com` (optionally also `new.fluffcy.com`, which doesn't affect Sharetribe). At switch-over we add `fluffcy.com` + `www.fluffcy.com` as custom domains in Render and repoint those two Cloudflare records — customers then only ever see fluffcy.com.

**M10 — Launch / switch-over (late December / early January)**
Production Supabase project, Stripe **live** keys + live webhook, Brevo sender domain (SPF/DKIM on fluffcy.com), final import run, point fluffcy.com DNS to Render, send "set your password" emails, monitor. Sharetribe stays untouched until you cancel it.
🔑 Production Supabase keys, Stripe live keys + live webhook secret, Brevo domain authentication (DNS records I'll give you), access to your domain's DNS settings, your Terms/Privacy/About texts final.
✅ *You test:* full real booking with a small amount, then refund it.

## 7. Accounts & keys — summary

| When | What | Where it goes |
|---|---|---|
| M1 | GitHub account + empty private repo; Render account | — |
| M2 | Supabase dev: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (public), `SUPABASE_SECRET_KEY` (secret) | `.env.local` + Render |
| M2 | Brevo SMTP login + SMTP key | Supabase dashboard (Auth → SMTP) |
| M6 | `STRIPE_SECRET_KEY` (test), `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (test), `STRIPE_WEBHOOK_SECRET` | `.env.local` + Render |
| M6 | `BREVO_API_KEY`, `CRON_SECRET` | `.env.local` + Render |
| M9 | `SHARETRIBE_CLIENT_ID`, `SHARETRIBE_CLIENT_SECRET` (Integration API) | `.env.local` only |
| M10 | Production Supabase keys, Stripe live keys + webhook secret, DNS access, Brevo domain records | Render + DNS provider |

## 8. Running costs (approx.)

- **Render**: free tier sleeps after 15 min idle (first visit takes ~30–60 s). Fine for testing; for launch I recommend **Starter ~$7/month**.
- **Supabase**: free tier is enough for testing, but free projects pause after a week of no activity. For production I recommend **Pro ~$25/month** (daily backups, no pausing) — or stay free and accept the risk.
- **Brevo**: free (300 emails/day).
- **Stripe**: no monthly fee; ~1.5% + €0.25 per EU card + Connect fees (≈ €2/active carer/month + 0.25% + €0.10 per payout) — paid from the 7%.
- **Maps**: free (OpenStreetMap / Nominatim, within fair-use limits).

## 9. Answers (2026-12-05)

1. Pay-after-accept and payout 24 h after end — **yes**.
2. One service type per listing + price units — **yes**.
3. Pet profiles — **yes** (decision 10).
4. Vets — **let each vet choose** per listing (decision 11).
5. Unread-messages email — **yes** (decision 13).
6. Cancellation policy — show your policy text on the booking page; refunds handled manually.
7. Availability calendars — **yes** (decision 12).
8. Paid plans (Render Starter, Supabase Pro) — **OK**; tell you when to open/buy them.

### Original questions

1. OK with **pay-after-accept** (decision 2.1) and **carer payout 24 h after the booking ends** (2.2)?
2. OK with **one service type per listing** and the **price units** in 2.5?
3. Should owners be able to describe their **pets** (name, type, breed, notes) on their profile/booking? Sharetribe may have this as custom fields — not in your list, so not planned yet.
4. Should vets use the same booking + payment flow, or just receive messages/enquiries (no online payment)?
5. Turn on the optional daily **"unread messages"** email? (default: off)
6. **Cancellation policy text**: since you handle refunds manually, I'll only show your policy text on the booking page — any wording/rules to display?
7. Do you want carer **availability calendars**, or is accept/decline enough for now? (Not planned — Sharetribe-style calendars can come later.)
