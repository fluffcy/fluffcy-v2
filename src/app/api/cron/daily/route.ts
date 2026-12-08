import { cronAuthorized } from "../auth";
import { sendListingReminders, sendUnreadDigests } from "@/lib/email";

// Daily (morning, Cyprus time): unread-message emails + "create your listing" reminders (day 2 / day 5).
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const [unreadDigests, listingReminders] = await Promise.all([sendUnreadDigests(), sendListingReminders()]);
  return Response.json({ unreadDigests, listingReminders });
}
