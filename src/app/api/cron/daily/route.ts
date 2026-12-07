import { cronAuthorized } from "../auth";
import { sendUnreadDigests } from "@/lib/email";

// Daily (morning, Cyprus time): "you have unread messages" emails.
// The 2-day / 5-day "create your listing" reminders join this job in M8.
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return new Response("Unauthorized", { status: 401 });
  const unreadDigests = await sendUnreadDigests();
  return Response.json({ unreadDigests });
}
