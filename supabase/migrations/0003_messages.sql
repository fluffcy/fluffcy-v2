-- Fluffcy v2 — M5: messages between owners and carers/vets

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  provider_id uuid not null references public.profiles (id) on delete cascade,
  last_message_at timestamptz,
  last_message_preview text,
  last_sender_id uuid,
  created_at timestamptz not null default now(),
  unique (listing_id, owner_id),
  check (owner_id <> provider_id)
);
create index conversations_owner_idx on public.conversations (owner_id, last_message_at desc);
create index conversations_provider_idx on public.conversations (provider_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  kind text not null default 'text' check (kind in ('text', 'system')),
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);
create index messages_sender_recent_idx on public.messages (sender_id, created_at desc);

create table public.conversation_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

-- ---------- Helpers ----------
create or replace function public.is_participant(cid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations c
    where c.id = cid and auth.uid() in (c.owner_id, c.provider_id)
  );
$$;

-- New conversation: provider comes from the listing (can't be faked); listing must be live.
create or replace function public.conversations_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  l record;
begin
  select provider_id, status into l from public.listings where id = new.listing_id;
  if l is null then raise exception 'Listing not found'; end if;
  new.provider_id := l.provider_id;
  if auth.uid() is not null then
    if new.owner_id <> auth.uid() then raise exception 'Not allowed'; end if;
    if l.status <> 'published' then raise exception 'Listing is not available'; end if;
  end if;
  new.last_message_at := null; new.last_message_preview := null; new.last_sender_id := null;
  return new;
end $$;
create trigger conversations_guard before insert on public.conversations
  for each row execute function public.conversations_guard();

-- Simple flood protection: at most 20 messages per minute per person.
create or replace function public.messages_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and (
    select count(*) from public.messages
    where sender_id = new.sender_id and created_at > now() - interval '1 minute'
  ) >= 20 then
    raise exception 'Too many messages, please slow down';
  end if;
  new.created_at := now();
  return new;
end $$;
create trigger messages_guard before insert on public.messages
  for each row execute function public.messages_guard();

-- Keep the inbox summary up to date, and count the sender's own message as read.
create or replace function public.messages_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations
    set last_message_at = new.created_at,
        last_message_preview = left(new.body, 140),
        last_sender_id = new.sender_id
    where id = new.conversation_id;
  if new.sender_id is not null then
    insert into public.conversation_reads (conversation_id, user_id, last_read_at)
      values (new.conversation_id, new.sender_id, new.created_at)
      on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;
  end if;
  return new;
end $$;
create trigger messages_after_insert after insert on public.messages
  for each row execute function public.messages_after_insert();

-- Inbox for the logged-in user: other person's first name, listing title, preview and unread count.
create or replace function public.inbox()
returns table (
  id uuid, listing_id uuid, listing_title text, other_id uuid, other_first_name text, other_role public.user_role,
  i_am_owner boolean, last_message_at timestamptz, last_message_preview text, last_sender_id uuid, unread int
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.listing_id, l.title,
         o.id, split_part(o.full_name, ' ', 1), o.role,
         c.owner_id = auth.uid(),
         c.last_message_at, c.last_message_preview, c.last_sender_id,
         (select count(*)::int from public.messages m
            where m.conversation_id = c.id and m.sender_id is distinct from auth.uid()
              and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz))
  from public.conversations c
  join public.listings l on l.id = c.listing_id
  join public.profiles o on o.id = case when c.owner_id = auth.uid() then c.provider_id else c.owner_id end
  left join public.conversation_reads r on r.conversation_id = c.id and r.user_id = auth.uid()
  where auth.uid() in (c.owner_id, c.provider_id)
  order by c.last_message_at desc nulls last, c.created_at desc;
$$;

create or replace function public.unread_total()
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(sum(x.unread), 0)::int from public.inbox() x;
$$;

grant execute on function public.inbox() to authenticated;
grant execute on function public.unread_total() to authenticated;
revoke execute on function public.inbox() from anon;
revoke execute on function public.unread_total() from anon;

-- ---------- Row-Level Security ----------
alter table public.conversations enable row level security;
create policy "conversations: participants read" on public.conversations for select to authenticated
  using ((select auth.uid()) in (owner_id, provider_id));
create policy "conversations: admins read" on public.conversations for select to authenticated using ((select public.is_admin()));
create policy "conversations: owner starts" on public.conversations for insert to authenticated
  with check (owner_id = (select auth.uid()));
grant select, insert on public.conversations to authenticated;

alter table public.messages enable row level security;
create policy "messages: participants read" on public.messages for select to authenticated
  using (public.is_participant(conversation_id));
create policy "messages: admins read" on public.messages for select to authenticated using ((select public.is_admin()));
create policy "messages: participants send" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and kind = 'text' and public.is_participant(conversation_id));
grant select, insert on public.messages to authenticated;

alter table public.conversation_reads enable row level security;
create policy "reads: own" on public.conversation_reads for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.is_participant(conversation_id));
grant select, insert, update on public.conversation_reads to authenticated;

grant all on public.conversations, public.messages, public.conversation_reads to service_role;

-- Live updates in the browser (Realtime respects the policies above).
alter publication supabase_realtime add table public.messages;
