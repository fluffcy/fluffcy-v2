/**
 * Launch email for users imported from Sharetribe: "Fluffcy has moved — set your password".
 *
 * Imported users got a random password (Sharetribe can't export passwords). This sends each of
 * them a one-click link that logs them in and opens the "set new password" page.
 * Links are made with Supabase's admin API (no Supabase email, so no Supabase rate limit) and
 * sent through Brevo. Each user is marked (app_metadata.welcome_sent_at) so re-running never
 * emails anyone twice. Users who have already logged in on the new site are skipped.
 *
 *   npx tsx --env-file=.env.production.local scripts/send-welcome-emails.mts                 # dry run: who would get it (counts only)
 *   npx tsx --env-file=.env.production.local scripts/send-welcome-emails.mts --to me@x.com --send   # one test email to one existing user
 *   npx tsx --env-file=.env.production.local scripts/send-welcome-emails.mts --send [--limit 50]    # the real thing
 *
 * Needs: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, BREVO_API_KEY, NEXT_PUBLIC_SITE_URL (https://fluffcy.com on launch day).
 * The link lasts as long as Supabase's "Email OTP expiration" (set it to 86400 = 24 h). After that,
 * the login page says the link expired and "Forgot your password?" sends a fresh one.
 */
import { createClient, type User } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const send = args.includes("--send");
const onlyTo = args.includes("--to") ? args[args.indexOf("--to") + 1]?.toLowerCase() : null;
const limit = args.includes("--limit") ? Number(args[args.indexOf("--limit") + 1]) : Infinity;

const SITE = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const brevo = process.env.BREVO_API_KEY;
if (!SITE || !url || !secret || (send && !brevo)) {
  console.error("Missing env: NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY" + (send ? ", BREVO_API_KEY" : ""));
  process.exit(1);
}
if (send && SITE.includes("localhost")) {
  console.error(`NEXT_PUBLIC_SITE_URL is ${SITE} — links would point at localhost. Stopping.`);
  process.exit(1);
}
const db = createClient(url, secret, { auth: { persistSession: false } });
const mask = (e: string) => e.replace(/^(.).*@/, "$1…@");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function emailHtml(firstName: string, link: string, role: string) {
  const extra =
    role === "owner"
      ? "Your account is ready: search for carers, message them and book online — all in one place."
      : "Your profile and listings have been moved over. Log in, check that everything looks right, and connect Stripe under <b>Payouts</b> so you can accept paid bookings (you keep 100% of your price).";
  return `<div style="font-family:Arial,sans-serif;background:#F7EFE4;padding:32px"><div style="max-width:480px;margin:0 auto;background:#fff;border-radius:16px;padding:32px">
<h2 style="color:#1B3A4B;margin:0 0 16px">Fluffcy has a new home 🐾</h2>
<div style="color:#1f2a30;line-height:1.5">
<p>Hi ${esc(firstName)},</p>
<p>We've moved Fluffcy to our own brand-new website — faster, simpler, and now also in Greek and Russian.</p>
<p>${extra}</p>
<p>For your security, passwords couldn't be moved. Tap the button below to choose a new password and you're in.</p>
</div>
<p style="margin:24px 0"><a href="${link}" style="background:#1B3A4B;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold">Set my password</a></p>
<p style="color:#5b6b73;font-size:13px;line-height:1.5">The button works for 24 hours. After that, go to <a href="${SITE}/forgot-password">${SITE!.replace(/^https?:\/\//, "")}/forgot-password</a> and we'll send you a new link.</p>
<p style="color:#5b6b73;font-size:12px;margin-top:24px">Fluffcy · Trusted pet care in Cyprus</p>
</div></div>`;
}

async function allAuthUsers() {
  const users: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) return users;
  }
}

const { data: profiles, error } = await db
  .from("profiles")
  .select("id, full_name, role, suspended_at, sharetribe_user_id")
  .not("sharetribe_user_id", "is", null);
if (error) throw error;
const byId = new Map((await allAuthUsers()).map((u) => [u.id, u]));

const skipped = { suspended: 0, alreadySent: 0, loggedIn: 0, noEmail: 0 };
const todo: { user: User; name: string; role: string }[] = [];
for (const p of profiles ?? []) {
  const u = byId.get(p.id);
  if (onlyTo) {
    if (u?.email?.toLowerCase() === onlyTo) todo.push({ user: u, name: p.full_name ?? "", role: p.role });
    continue;
  }
  if (!u?.email || u.email.endsWith(".invalid")) skipped.noEmail++;
  else if (p.suspended_at) skipped.suspended++;
  else if (u.app_metadata?.welcome_sent_at) skipped.alreadySent++;
  else if (u.last_sign_in_at) skipped.loggedIn++;
  else todo.push({ user: u, name: p.full_name ?? "", role: p.role });
}
if (onlyTo && todo.length === 0) {
  // Test mode also works for a non-imported account (e.g. your own) so you can see the email.
  const u = [...byId.values()].find((x) => x.email?.toLowerCase() === onlyTo);
  if (u) {
    const { data: p } = await db.from("profiles").select("full_name, role").eq("id", u.id).single();
    todo.push({ user: u, name: p?.full_name ?? "", role: p?.role ?? "owner" });
  }
}

const batch = todo.slice(0, limit);
const roles = batch.reduce<Record<string, number>>((acc, x) => ((acc[x.role] = (acc[x.role] ?? 0) + 1), acc), {});
console.log(`Imported profiles: ${profiles?.length ?? 0}`);
console.log(`Skipped: ${JSON.stringify(skipped)}`);
console.log(`${send ? "Sending" : "Would send"} ${batch.length} email(s) ${JSON.stringify(roles)} with links to ${SITE}`);
if (!send) {
  console.log("Dry run — nothing sent. Add --send to send.");
  process.exit(0);
}

let ok = 0, failed = 0;
for (const { user, name, role } of batch) {
  const email = user.email!;
  const { data: link, error: linkError } = await db.auth.admin.generateLink({ type: "recovery", email });
  if (linkError || !link.properties?.hashed_token) {
    console.error(`  ✗ ${mask(email)}: ${linkError?.message ?? "no token"}`);
    failed++;
    continue;
  }
  const href = `${SITE}/api/auth/confirm?token_hash=${link.properties.hashed_token}&type=recovery`;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": brevo!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: "noreply@fluffcy.com", name: "Fluffcy" },
      to: [{ email }],
      subject: "Fluffcy has a new home — set your password",
      htmlContent: emailHtml(name.trim().split(/\s+/)[0] || "there", href, role),
    }),
  });
  if (!res.ok) {
    console.error(`  ✗ ${mask(email)}: Brevo ${res.status} ${await res.text()}`);
    failed++;
    continue;
  }
  await db.auth.admin.updateUserById(user.id, {
    app_metadata: { ...user.app_metadata, welcome_sent_at: new Date().toISOString() },
  });
  ok++;
  console.log(`  ✓ ${mask(email)}`);
  await new Promise((r) => setTimeout(r, 250)); // stay well under Brevo's rate limit
}
console.log(`Done: ${ok} sent, ${failed} failed.`);
