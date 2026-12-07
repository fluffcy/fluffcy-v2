-- Daily "you have unread messages" email: who should get one?
-- Messages from the other person, unread for 12+ hours (only the last 7 days count), max one email per ~day.
create or replace function public.unread_digest_candidates()
returns table (user_id uuid, first_name text, unread int)
language sql stable security definer set search_path = '' as $$
  select p.id, split_part(p.full_name, ' ', 1), count(*)::int
  from public.conversations c
  join public.profiles p on p.id in (c.owner_id, c.provider_id)
  join public.messages m on m.conversation_id = c.id and m.sender_id is distinct from p.id
  left join public.conversation_reads r on r.conversation_id = c.id and r.user_id = p.id
  where m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz)
    and m.created_at < now() - interval '12 hours'
    and m.created_at > now() - interval '7 days'
    and p.suspended_at is null
    and not exists (
      select 1 from public.email_log e
      where e.user_id = p.id and e.kind = 'unread_digest' and e.sent_at > now() - interval '23 hours'
    )
  group by p.id, p.full_name;
$$;
revoke execute on function public.unread_digest_candidates() from public, anon, authenticated;
grant execute on function public.unread_digest_candidates() to service_role;
