import "server-only";

/** Scheduled jobs call these routes with "Authorization: Bearer <CRON_SECRET>". */
export function cronAuthorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  return !!secret && secret.length >= 32 && req.headers.get("authorization") === `Bearer ${secret}`;
}
