-- Booking updates posted in the chat shouldn't count as "unread" for the person who caused them
-- (e.g. the owner who just sent a request, or who just posted a review).
create or replace function public.booking_note(bid uuid, event text)
returns void language plpgsql security definer set search_path = '' as $$
declare conv uuid;
begin
  insert into public.messages (conversation_id, sender_id, body, kind)
  select b.conversation_id, null, 'booking:' || event || ':' || b.id, 'system'
  from public.bookings b where b.id = bid and b.conversation_id is not null
  returning conversation_id into conv;
  if conv is not null and auth.uid() is not null then
    insert into public.conversation_reads (conversation_id, user_id, last_read_at)
      values (conv, auth.uid(), now())
      on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;
  end if;
end $$;
revoke execute on function public.booking_note(uuid, text) from public, anon, authenticated;
grant execute on function public.booking_note(uuid, text) to service_role;
