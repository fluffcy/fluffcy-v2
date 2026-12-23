import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/stripe";
import { formatEuro, listingChecklist } from "@/lib/listings";
import { isLocale, localePath, type Locale } from "@/i18n/config";
import en from "@/i18n/dictionaries/en.json";
import el from "@/i18n/dictionaries/el.json";
import ru from "@/i18n/dictionaries/ru.json";
import { formatRange } from "@/lib/bookings";

// Only the necessary emails (users rarely read email — everything is also on the website).
// Sent through Brevo's API. Without BREVO_API_KEY they are skipped (logged), never blocking the action.

const FROM = { email: "noreply@fluffcy.com", name: "Fluffcy" };
// Replies go to a real inbox, so users can simply answer an email when they need help.
const REPLY_TO = { email: "support@fluffcy.com", name: "Fluffcy" };

function layout(title: string, body: string, cta?: { label: string; url: string }) {
  const button = cta
    ? `<p style="margin:24px 0"><a href="${cta.url}" style="background:#1B3A4B;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold">${cta.label}</a></p>`
    : "";
  return `<div style="font-family:Arial,sans-serif;background:#F7EFE4;padding:32px"><div style="max-width:480px;margin:0 auto;background:#fff;border-radius:16px;padding:32px"><h2 style="color:#1B3A4B;margin:0 0 16px">${title}</h2><div style="color:#1f2a30;line-height:1.5">${body}</div>${button}<p style="color:#5b6b73;font-size:12px;margin-top:24px">Fluffcy · Trusted pet care in Cyprus</p></div></div>`;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function sendEmail(to: string, subject: string, html: string, replyTo: { email: string; name?: string } = REPLY_TO) {
  const key = process.env.BREVO_API_KEY;
  if (!key) {
    console.info(`[email skipped — no BREVO_API_KEY] ${subject} → ${to.replace(/(.).+@/, "$1…@")}`);
    return false;
  }
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: FROM, replyTo, to: [{ email: to }], subject, htmlContent: html }),
    });
    if (!res.ok) console.error(`[email] Brevo ${res.status}: ${await res.text()}`);
    return res.ok;
  } catch (e) {
    console.error("[email] failed", e);
    return false;
  }
}

/**
 * New sign-up → Brevo contact (replaces the old "Sign-ups → Brevo" Zap).
 * Optional list ids (comma-separated): BREVO_LIST_IDS for everyone, plus BREVO_LIST_IDS_OWNER /
 * BREVO_LIST_IDS_CARER / BREVO_LIST_IDS_VET by account type. Never throws.
 */
export async function addBrevoContact(email: string, fullName: string, role: string) {
  const key = process.env.BREVO_API_KEY;
  if (!key) return;
  const ids = (v?: string) => (v ?? "").split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n > 0);
  const listIds = [...new Set([...ids(process.env.BREVO_LIST_IDS), ...ids(process.env[`BREVO_LIST_IDS_${role.toUpperCase()}`])])];
  const [first, ...rest] = fullName.trim().split(/\s+/);
  try {
    const res = await fetch("https://api.brevo.com/v3/contacts", {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        email,
        attributes: { FIRSTNAME: first ?? "", LASTNAME: rest.join(" ") },
        ...(listIds.length ? { listIds } : {}),
        updateEnabled: true,
      }),
    });
    if (!res.ok) console.error(`[brevo] add contact ${res.status}: ${await res.text()}`);
  } catch (e) {
    console.error("[brevo] add contact failed", e);
  }
}

/** Account deleted → remove the Brevo contact too. Never throws. */
export async function removeBrevoContact(email: string) {
  const key = process.env.BREVO_API_KEY;
  if (!key) return;
  try {
    const res = await fetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(email)}?identifierType=email_id`, {
      method: "DELETE",
      headers: { "api-key": key, accept: "application/json" },
    });
    if (!res.ok && res.status !== 404) console.error(`[brevo] remove contact ${res.status}: ${await res.text()}`);
  } catch (e) {
    console.error("[brevo] remove contact failed", e);
  }
}

/** Contact form → our support inbox. Answering the email answers the person who wrote. */
export async function sendContactMessage(m: {
  name: string;
  email: string;
  topic: string;
  message: string;
  locale: string;
  account: { id: string; email: string; role: string } | null;
}) {
  const row = (k: string, v: string) => `<p style="margin:0 0 6px"><strong>${k}:</strong> ${esc(v)}</p>`;
  const body =
    row("From", `${m.name} <${m.email}>`) +
    row("Topic", m.topic) +
    row("Language", m.locale) +
    row("Account", m.account ? `${m.account.role}, ${m.account.email}` : "not logged in") +
    `<p style="white-space:pre-wrap;border-top:1px solid #efe3d1;padding-top:16px;margin-top:16px">${esc(m.message)}</p>`;
  const subject = `[Contact form] ${m.topic}: ${m.name}`.replace(/[\r\n]+/g, " ");
  return sendEmail(REPLY_TO.email, subject, layout("New message from the website", body), { email: m.email, name: m.name });
}

async function emailOf(userId: string) {
  const { data } = await createAdminClient().auth.admin.getUserById(userId);
  return data.user?.email ?? null;
}

type BookingEvent = "requested" | "accepted" | "declined" | "paid";

/** Booking emails. Never throws. */
export async function emailBookingEvent(bookingId: string, event: BookingEvent) {
  try {
    const db = createAdminClient();
    const { data: b } = await db
      .from("bookings")
      .select("id, owner_id, provider_id, start_date, end_date, total_cents, payout_cents, listing:listings(title)")
      .eq("id", bookingId)
      .single();
    if (!b) return;
    const listing = (Array.isArray(b.listing) ? b.listing[0] : b.listing) as { title: string } | null;
    const title = esc(listing?.title ?? "your listing");
    const when = formatRange(b.start_date, b.end_date);
    const url = `${siteUrl()}/bookings/${b.id}`;
    const names = await db.from("profiles").select("id, full_name").in("id", [b.owner_id, b.provider_id]);
    const first = (id: string) => esc((names.data?.find((p) => p.id === id)?.full_name ?? "").split(" ")[0] || "there");

    if (event === "requested") {
      const to = await emailOf(b.provider_id);
      if (to) await sendEmail(to, `New booking request: ${when}`, layout(`Hi ${first(b.provider_id)}, you have a new request`,
        `${first(b.owner_id)} would like to book <strong>${title}</strong> for <strong>${when}</strong>. Please accept or decline within 72 hours.`,
        { label: "View request", url }));
    } else if (event === "accepted") {
      const to = await emailOf(b.owner_id);
      if (to) await sendEmail(to, `${first(b.provider_id)} accepted your booking — please pay to confirm`, layout(`Good news, ${first(b.owner_id)}!`,
        `${first(b.provider_id)} accepted your request for <strong>${title}</strong> (${when}). Pay <strong>${formatEuro(b.total_cents)}</strong> within 48 hours to confirm.`,
        { label: "Pay now", url }));
    } else if (event === "declined") {
      const to = await emailOf(b.owner_id);
      if (to) await sendEmail(to, `Your booking request was declined`, layout(`Sorry, ${first(b.owner_id)}`,
        `${first(b.provider_id)} can't take your booking for <strong>${title}</strong> (${when}). There are other great carers on Fluffcy.`,
        { label: "Find another carer", url: `${siteUrl()}/search` }));
    } else if (event === "paid") {
      const [ownerTo, providerTo] = await Promise.all([emailOf(b.owner_id), emailOf(b.provider_id)]);
      if (ownerTo) await sendEmail(ownerTo, `Booking confirmed: ${when}`, layout(`You're all set, ${first(b.owner_id)}! 🐾`,
        `Your booking for <strong>${title}</strong> (${when}) is confirmed and paid.`, { label: "View booking", url }));
      if (providerTo) await sendEmail(providerTo, `Booking confirmed and paid: ${when}`, layout(`New confirmed booking, ${first(b.provider_id)}!`,
        `${first(b.owner_id)} paid for <strong>${title}</strong> (${when}). You'll receive <strong>${formatEuro(b.payout_cents)}</strong> 24 hours after the booking ends.`,
        { label: "View booking", url }));
    }
  } catch (e) {
    console.error("[email] booking event failed", e);
  }
}

/** Listing approved / sent back. Never throws. */
export async function emailListingReviewed(listingId: string, approved: boolean, reason?: string) {
  try {
    const db = createAdminClient();
    const { data: l } = await db.from("listings").select("id, title, provider_id").eq("id", listingId).single();
    if (!l) return;
    const to = await emailOf(l.provider_id);
    if (!to) return;
    const title = esc(l.title);
    if (approved)
      await sendEmail(to, `Your listing is live: ${l.title}`, layout("Your listing is live! 🎉",
        `<strong>${title}</strong> has been approved and pet owners can now find you on Fluffcy.`,
        { label: "View listing", url: `${siteUrl()}/listings/${l.id}` }));
    else
      await sendEmail(to, `Your listing needs a few changes`, layout("Almost there",
        `Our team reviewed <strong>${title}</strong> and asks for a few changes:<br><br><em>${esc(reason ?? "")}</em>`,
        { label: "Edit listing", url: `${siteUrl()}/dashboard/listings/${l.id}` }));
  } catch (e) {
    console.error("[email] listing review failed", e);
  }
}

/** Daily: one email to people with messages unread for 12+ hours (max once a day). */
export async function sendUnreadDigests() {
  const db = createAdminClient();
  const { data } = await db.rpc("unread_digest_candidates");
  let sent = 0;
  for (const row of (data ?? []) as { user_id: string; first_name: string; unread: number }[]) {
    const to = await emailOf(row.user_id);
    if (!to) continue;
    const ok = await sendEmail(to, `You have ${row.unread} unread message${row.unread === 1 ? "" : "s"} on Fluffcy`,
      layout(`Hi ${esc(row.first_name)}`, `You have <strong>${row.unread}</strong> unread message${row.unread === 1 ? "" : "s"} waiting for you.`,
        { label: "Open inbox", url: `${siteUrl()}/inbox` }));
    if (ok) {
      await db.from("email_log").insert({ user_id: row.user_id, kind: "unread_digest" });
      sent++;
    }
  }
  return sent;
}

const REMINDER_TEXT = {
  en: {
    subject: "You're almost done: finish your Fluffcy listing",
    subjectLate: "Pet owners in Cyprus are looking for carers like you",
    hi: "Hi",
    draft: "Your listing <b>“{title}”</b> is saved as a draft. Owners can't see it until you finish these steps:",
    none: "Your Fluffcy account is ready, but owners can't find you yet. Create your listing: your service, price, a photo and your area. It takes about 10 minutes.",
    after: "Once you submit, we review it within a day. Reply to this email if anything is unclear and we'll help.",
    cta: "Continue my listing",
    ctaNew: "Create my listing",
  },
  el: {
    subject: "Σχεδόν έτοιμο: ολοκλήρωσε την αγγελία σου στο Fluffcy",
    subjectLate: "Ιδιοκτήτες κατοικιδίων στην Κύπρο ψάχνουν φροντιστές σαν εσένα",
    hi: "Γεια σου",
    draft: "Η αγγελία σου <b>«{title}»</b> είναι αποθηκευμένη ως πρόχειρο. Οι ιδιοκτήτες δεν τη βλέπουν μέχρι να ολοκληρώσεις αυτά:",
    none: "Ο λογαριασμός σου στο Fluffcy είναι έτοιμος, αλλά οι ιδιοκτήτες δεν μπορούν να σε βρουν ακόμα. Δημιούργησε την αγγελία σου: υπηρεσία, τιμή, μία φωτογραφία και περιοχή. Θέλει περίπου 10 λεπτά.",
    after: "Μόλις την υποβάλεις, την ελέγχουμε μέσα σε μία μέρα. Απάντησε σε αυτό το email αν κάτι δεν είναι ξεκάθαρο και θα σε βοηθήσουμε.",
    cta: "Συνέχεια της αγγελίας μου",
    ctaNew: "Δημιουργία αγγελίας",
  },
  ru: {
    subject: "Почти готово: завершите объявление на Fluffcy",
    subjectLate: "Владельцы питомцев на Кипре ищут таких, как вы",
    hi: "Здравствуйте,",
    draft: "Ваше объявление <b>«{title}»</b> сохранено как черновик. Владельцы не увидят его, пока вы не завершите эти шаги:",
    none: "Ваш аккаунт на Fluffcy готов, но владельцы пока не могут вас найти. Создайте объявление: услуга, цена, фото и район. Это займёт около 10 минут.",
    after: "После отправки мы проверим его в течение дня. Если что-то непонятно, просто ответьте на это письмо, и мы поможем.",
    cta: "Продолжить объявление",
    ctaNew: "Создать объявление",
  },
} as const;

/** Which step of the listing editor fixes each missing item. */
const STEP_FOR = {
  title: "details", description: "details", price: "details", photos: "photos",
  location: "location", availability: "availability", questionnaire: "verify", id: "verify",
} as const;

/** Daily: remind carers/vets who verified their email but haven't submitted a listing (day 2 and day 5).
 *  In their language, linking to their own draft and naming exactly what is still missing. */
export async function sendListingReminders() {
  const db = createAdminClient();
  const { data } = await db.rpc("listing_reminder_candidates");
  let sent = 0;
  for (const row of (data ?? []) as { user_id: string; first_name: string; kind: string }[]) {
    const to = await emailOf(row.user_id);
    if (!to) continue;
    const { data: profile } = await db.from("profiles").select("locale, role, sharetribe_user_id").eq("id", row.user_id).single();
    const locale: Locale = isLocale(profile?.locale ?? undefined) ? (profile!.locale as Locale) : "en";
    const tx = REMINDER_TEXT[locale];
    const labels = (locale === "el" ? el : locale === "ru" ? ru : en).listingForm.checklist;

    const { data: draft } = await db
      .from("listings")
      .select("id, title, description, price_cents, lat_public, default_weekdays")
      .eq("provider_id", row.user_id)
      .eq("status", "draft")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let body = esc(tx.none);
    let url = `${siteUrl()}${localePath(locale, "/dashboard/listings/new")}`;
    let label: string = tx.ctaNew;
    if (draft) {
      const [{ count: photos }, { data: idDoc }, { data: quiz }] = await Promise.all([
        db.from("listing_photos").select("id", { count: "exact", head: true }).eq("listing_id", draft.id),
        db.from("id_documents").select("id").eq("user_id", row.user_id).neq("status", "rejected").limit(1).maybeSingle(),
        db.from("carer_questionnaires").select("user_id").eq("user_id", row.user_id).maybeSingle(),
      ]);
      const quizDone = profile?.role !== "carer" ? null : !!profile?.sharetribe_user_id || !!quiz;
      const checklist = listingChecklist(draft, photos ?? 0, !!idDoc, quizDone);
      const missing = (Object.keys(checklist) as (keyof typeof STEP_FOR)[]).filter((k) => !checklist[k]);
      const step = missing.length ? STEP_FOR[missing[0]] : "verify";
      url = `${siteUrl()}${localePath(locale, `/dashboard/listings/${draft.id}`)}?step=${step}`;
      label = tx.cta;
      body =
        tx.draft.replace("{title}", esc(draft.title || "Fluffcy")) +
        `<ul style="padding-left:20px">${missing.map((k) => `<li>${esc(labels[k])}</li>`).join("")}</ul>`;
    }
    const late = row.kind === "listing_reminder_5d";
    const ok = await sendEmail(
      to,
      late ? tx.subjectLate : tx.subject,
      layout(`${tx.hi} ${esc(row.first_name)} 🐾`, `${body}<p>${esc(tx.after)}</p>`, { label, url }),
    );
    if (ok) {
      await db.from("email_log").insert({ user_id: row.user_id, kind: row.kind });
      sent++;
    }
  }
  return sent;
}
