-- M9: users imported from Sharetribe must not get "finish your listing" reminders
-- (they never signed up on this site; they get one "set your password" email at launch instead).
create or replace function public.listing_reminder_candidates()
returns table (user_id uuid, first_name text, kind text)
language sql stable security definer set search_path = '' as $$
  with c as (
    select p.id, split_part(p.full_name, ' ', 1) as first_name,
           case when p.created_at < now() - interval '5 days' then 'listing_reminder_5d' else 'listing_reminder_2d' end as kind
    from public.profiles p
    join auth.users u on u.id = p.id and u.email_confirmed_at is not null
    where p.role in ('carer', 'vet')
      and p.suspended_at is null
      and p.sharetribe_user_id is null
      and p.created_at < now() - interval '2 days'
      and p.created_at > now() - interval '30 days'
      and not exists (select 1 from public.listings l where l.provider_id = p.id and l.status <> 'draft')
  )
  select c.id, c.first_name, c.kind from c
  where not exists (select 1 from public.email_log e where e.user_id = c.id and e.kind = c.kind);
$$;
revoke execute on function public.listing_reminder_candidates() from public, anon, authenticated;
grant execute on function public.listing_reminder_candidates() to service_role;
