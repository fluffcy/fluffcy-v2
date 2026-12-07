-- Scheduled calls to the website's job routes (payouts hourly, daily emails).
-- The shared secret is stored encrypted in Supabase Vault (name: fluffcy_cron_secret),
-- created separately so it never appears in this file:
--   select vault.create_secret('<CRON_SECRET value>', 'fluffcy_cron_secret');
create extension if not exists pg_net;

create or replace function public.call_job(path text)
returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://fluffcy.onrender.com' || path,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'fluffcy_cron_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$;
revoke execute on function public.call_job(text) from public, anon, authenticated;

-- Every hour at :05 — send carers their payouts (24 h after bookings end)
select cron.schedule('fluffcy-payouts', '5 * * * *', $$select public.call_job('/api/cron/payouts')$$);
-- Every day at 07:00 UTC (09:00 Cyprus in winter, 10:00 in summer) — unread-message emails
select cron.schedule('fluffcy-daily', '0 7 * * *', $$select public.call_job('/api/cron/daily')$$);
