-- Fluffcy v2 — M6: bookings, fees, availability checks, scheduled jobs, Stripe bookkeeping, email log

-- ---------- Settings (fees and timings; editable by admins later) ----------
create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.settings (key, value) values
  ('service_fee_pct', '7'),
  ('commission_pct', '0'),
  ('request_expiry_hours', '72'),
  ('payment_expiry_hours', '48'),
  ('payout_delay_hours', '24');
alter table public.settings enable row level security;
create policy "settings: everyone reads" on public.settings for select to anon, authenticated using (true);
create policy "settings: admins update" on public.settings for update to authenticated using ((select public.is_admin()));
grant select on public.settings to anon, authenticated;
grant update (value, updated_at) on public.settings to authenticated;

create or replace function public.setting_num(k text)
returns numeric language sql stable security definer set search_path = '' as $$
  select (value #>> '{}')::numeric from public.settings where key = k;
$$;

-- ---------- Bookings ----------
create type public.booking_status as enum ('requested', 'declined', 'expired', 'accepted', 'paid', 'cancelled', 'completed', 'refunded');
create type public.payout_status as enum ('pending', 'held', 'transferred', 'reversed');

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete restrict,
  owner_id uuid not null references public.profiles (id),
  provider_id uuid not null references public.profiles (id),
  conversation_id uuid references public.conversations (id) on delete set null,
  start_date date not null,
  end_date date not null,
  units_per_day int not null default 1 check (units_per_day between 1 and 10),
  quantity int not null check (quantity > 0),
  unit_price_cents int not null,
  subtotal_cents int not null,
  service_fee_pct numeric(5, 2) not null,
  service_fee_cents int not null,
  commission_pct numeric(5, 2) not null,
  commission_cents int not null,
  total_cents int not null,
  payout_cents int not null,
  currency text not null default 'EUR',
  note text check (char_length(note) <= 2000),
  decline_reason text check (char_length(decline_reason) <= 1000),
  status public.booking_status not null default 'requested',
  expires_at timestamptz,
  accepted_at timestamptz,
  paid_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id),
  completed_at timestamptz,
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  stripe_charge_id text,
  stripe_transfer_id text,
  payout_status public.payout_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  check (end_date - start_date <= 60)
);
create index bookings_listing_active_idx on public.bookings (listing_id, start_date, end_date) where status in ('accepted', 'paid');
create index bookings_owner_idx on public.bookings (owner_id, created_at desc);
create index bookings_provider_idx on public.bookings (provider_id, created_at desc);
create index bookings_jobs_idx on public.bookings (status, expires_at);
create trigger bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

create table public.booking_pets (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  pet_id uuid not null references public.pets (id) on delete cascade,
  primary key (booking_id, pet_id)
);

-- Stripe webhook events already handled (so a repeated delivery is ignored)
create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);
alter table public.stripe_events enable row level security; -- server only

-- Which emails were sent (prevents duplicates, e.g. reminders and daily digests)
create table public.email_log (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete cascade,
  kind text not null,
  ref text,
  sent_at timestamptz not null default now()
);
create index email_log_user_kind_idx on public.email_log (user_id, kind, sent_at desc);
alter table public.email_log enable row level security; -- server only

grant all on public.settings, public.bookings, public.booking_pets, public.stripe_events, public.email_log to service_role;

-- ---------- Availability helpers ----------
-- Days a booking occupies: boarding = nights (start .. end-1), everything else = each day start .. end.
create or replace function public.booking_days(svc public.service_code, s date, e date)
returns setof date language sql immutable as $$
  select generate_series(s, case when svc = 'boarding' then e - 1 else e end, interval '1 day')::date;
$$;

-- Is the listing open on this day (weekly default + exceptions)? Ignores bookings.
create or replace function public.listing_day_open(lid uuid, d date)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select a.status = 'open' from public.listing_availability a where a.listing_id = lid and a.date = d),
    (select extract(dow from d)::smallint = any (l.default_weekdays) from public.listings l where l.id = lid)
  );
$$;

-- How many accepted/paid bookings use this day.
create or replace function public.listing_day_load(lid uuid, d date, exclude_booking uuid default null)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int
  from public.bookings b join public.listings l on l.id = b.listing_id
  where b.listing_id = lid and b.status in ('accepted', 'paid')
    and b.id is distinct from exclude_booking
    and b.start_date <= d
    and (case when l.service_type = 'boarding' then b.end_date > d else b.end_date >= d end);
$$;

-- Fully booked days (public: no details about who booked).
create or replace function public.listing_booked_days(lid uuid, from_date date, to_date date)
returns setof date language sql stable security definer set search_path = '' as $$
  select g::date from generate_series(from_date, least(to_date, from_date + 400), interval '1 day') g
  where public.listing_day_load(lid, g::date) >= (select l.daily_capacity from public.listings l where l.id = lid);
$$;
grant execute on function public.listing_booked_days(uuid, date, date) to anon, authenticated;

create or replace function public.booking_days_available(lid uuid, s date, e date, exclude_booking uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1
    from public.listings l, public.booking_days(l.service_type, s, e) d
    where l.id = lid
      and (not public.listing_day_open(lid, d) or public.listing_day_load(lid, d, exclude_booking) >= l.daily_capacity)
  );
$$;

-- System message in the booking's conversation. Body is a code the website translates: "booking:<event>:<booking id>".
create or replace function public.booking_note(bid uuid, event text)
returns void language sql security definer set search_path = '' as $$
  insert into public.messages (conversation_id, sender_id, body, kind)
  select b.conversation_id, null, 'booking:' || event || ':' || b.id, 'system'
  from public.bookings b where b.id = bid and b.conversation_id is not null;
$$;

-- ---------- Booking actions (the only way bookings change; each checks who is asking) ----------
create or replace function public.request_booking(
  p_listing uuid, p_start date, p_end date, p_units_per_day int, p_pets uuid[], p_note text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  l record;
  today date := (now() at time zone 'Asia/Nicosia')::date;
  days int;
  qty int;
  fee_pct numeric := public.setting_num('service_fee_pct');
  com_pct numeric := public.setting_num('commission_pct');
  sub int; fee int; com int;
  conv uuid;
  bid uuid;
begin
  if uid is null then raise exception 'Please log in'; end if;
  select * into l from public.listings where id = p_listing;
  if l is null or l.status <> 'published' then raise exception 'Listing is not available'; end if;
  if l.booking_mode <> 'request_and_pay' then raise exception 'This listing takes enquiries only'; end if;
  if l.provider_id = uid then raise exception 'You cannot book your own listing'; end if;
  if l.price_cents is null then raise exception 'Listing has no price'; end if;
  if p_start < today or p_end < p_start or p_end - p_start > 60 then raise exception 'Invalid dates'; end if;
  if l.service_type = 'boarding' and p_end <= p_start then raise exception 'Choose at least one night'; end if;
  if p_units_per_day is null or p_units_per_day < 1 or p_units_per_day > 10 then raise exception 'Invalid quantity'; end if;
  if coalesce(array_length(p_pets, 1), 0) = 0 then raise exception 'Choose at least one pet'; end if;
  if exists (select 1 from unnest(p_pets) x where not exists (select 1 from public.pets p where p.id = x and p.owner_id = uid)) then
    raise exception 'Invalid pets';
  end if;
  if not public.booking_days_available(p_listing, p_start, p_end) then raise exception 'Some of these dates are not available'; end if;

  select count(*) into days from public.booking_days(l.service_type, p_start, p_end);
  qty := case when l.service_type = 'boarding' then days else days * p_units_per_day end;
  sub := qty * l.price_cents;
  fee := round(sub * fee_pct / 100);
  com := round(sub * com_pct / 100);

  select id into conv from public.conversations where listing_id = p_listing and owner_id = uid;
  if conv is null then
    insert into public.conversations (listing_id, owner_id, provider_id) values (p_listing, uid, l.provider_id) returning id into conv;
  end if;

  insert into public.bookings (
    listing_id, owner_id, provider_id, conversation_id, start_date, end_date, units_per_day, quantity,
    unit_price_cents, subtotal_cents, service_fee_pct, service_fee_cents, commission_pct, commission_cents,
    total_cents, payout_cents, note, status, expires_at
  ) values (
    p_listing, uid, l.provider_id, conv, p_start, p_end,
    case when l.service_type = 'boarding' then 1 else p_units_per_day end, qty,
    l.price_cents, sub, fee_pct, fee, com_pct, com, sub + fee, sub - com,
    nullif(left(trim(p_note), 2000), ''), 'requested',
    now() + make_interval(hours => public.setting_num('request_expiry_hours')::int)
  ) returning id into bid;

  insert into public.booking_pets (booking_id, pet_id) select bid, x from unnest(p_pets) x on conflict do nothing;
  perform public.booking_note(bid, 'requested');
  return bid;
end $$;

create or replace function public.accept_booking(bid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare b record; ready boolean;
begin
  select * into b from public.bookings where id = bid for update;
  if b is null or b.provider_id <> auth.uid() then raise exception 'Not allowed'; end if;
  if b.status <> 'requested' or b.expires_at < now() then raise exception 'This request can no longer be accepted'; end if;
  select stripe_charges_enabled and stripe_payouts_enabled into ready from public.profiles where id = b.provider_id;
  if not coalesce(ready, false) then raise exception 'STRIPE_NOT_CONNECTED'; end if;
  if not public.booking_days_available(b.listing_id, b.start_date, b.end_date, bid) then
    raise exception 'Some of these dates are no longer available';
  end if;
  update public.bookings
    set status = 'accepted', accepted_at = now(),
        expires_at = now() + make_interval(hours => public.setting_num('payment_expiry_hours')::int)
    where id = bid;
  perform public.booking_note(bid, 'accepted');
end $$;

create or replace function public.decline_booking(bid uuid, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  select * into b from public.bookings where id = bid for update;
  if b is null or b.provider_id <> auth.uid() then raise exception 'Not allowed'; end if;
  if b.status <> 'requested' then raise exception 'This request can no longer be declined'; end if;
  update public.bookings set status = 'declined', decline_reason = nullif(left(trim(reason), 1000), '') where id = bid;
  perform public.booking_note(bid, 'declined');
end $$;

-- Owner withdraws a request (only before paying; paid bookings are cancelled by an admin).
create or replace function public.cancel_booking_request(bid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  select * into b from public.bookings where id = bid for update;
  if b is null or b.owner_id <> auth.uid() then raise exception 'Not allowed'; end if;
  if b.status not in ('requested', 'accepted') then raise exception 'This booking can no longer be cancelled here'; end if;
  update public.bookings set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid() where id = bid;
  perform public.booking_note(bid, 'cancelled');
end $$;

-- Called by the server when Stripe confirms the payment (never by users).
create or replace function public.mark_booking_paid(bid uuid, p_session text, p_intent text, p_charge text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  select * into b from public.bookings where id = bid for update;
  if b is null then return false; end if;
  if b.status = 'paid' then return true; end if; -- already handled
  if b.status not in ('accepted', 'expired') then return false; end if;
  update public.bookings
    set status = 'paid', paid_at = now(), expires_at = null,
        stripe_checkout_session_id = p_session, stripe_payment_intent_id = p_intent, stripe_charge_id = p_charge
    where id = bid;
  perform public.booking_note(bid, 'paid');
  return true;
end $$;

-- Every 15 minutes: expire old requests / unpaid acceptances, complete finished bookings.
create or replace function public.run_booking_jobs()
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    update public.bookings set status = 'expired'
    where status in ('requested', 'accepted') and expires_at < now()
    returning id
  loop
    perform public.booking_note(r.id, 'expired');
  end loop;

  for r in
    update public.bookings set status = 'completed', completed_at = now()
    where status = 'paid' and end_date < (now() at time zone 'Asia/Nicosia')::date
    returning id
  loop
    perform public.booking_note(r.id, 'completed');
  end loop;
end $$;

revoke execute on function public.mark_booking_paid(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.run_booking_jobs() from public, anon, authenticated;
revoke execute on function public.booking_note(uuid, text) from public, anon, authenticated;
grant execute on function public.request_booking(uuid, date, date, int, uuid[], text) to authenticated;
grant execute on function public.accept_booking(uuid) to authenticated;
grant execute on function public.decline_booking(uuid, text) to authenticated;
grant execute on function public.cancel_booking_request(uuid) to authenticated;

-- ---------- Row-Level Security ----------
alter table public.bookings enable row level security;
create policy "bookings: parties read" on public.bookings for select to authenticated
  using ((select auth.uid()) in (owner_id, provider_id));
create policy "bookings: admins read" on public.bookings for select to authenticated using ((select public.is_admin()));
grant select on public.bookings to authenticated; -- changes only through the functions above

alter table public.booking_pets enable row level security;
create policy "booking_pets: parties read" on public.booking_pets for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id and ((select auth.uid()) in (b.owner_id, b.provider_id) or (select public.is_admin()))));
grant select on public.booking_pets to authenticated;

-- Carers can see the pets in bookings made with them
create policy "pets: provider sees booked pets" on public.pets for select to authenticated
  using (exists (
    select 1 from public.booking_pets bp join public.bookings b on b.id = bp.booking_id
    where bp.pet_id = pets.id and b.provider_id = (select auth.uid())
  ));

-- Phone numbers are shared once a booking is paid.
create or replace function public.booking_contact(bid uuid)
returns table (full_name text, phone text) language sql stable security definer set search_path = '' as $$
  select p.full_name, p.phone
  from public.bookings b
  join public.profiles p on p.id = case when b.owner_id = auth.uid() then b.provider_id else b.owner_id end
  where b.id = bid and auth.uid() in (b.owner_id, b.provider_id) and b.status in ('paid', 'completed');
$$;
grant execute on function public.booking_contact(uuid) to authenticated;

-- ---------- Schedule ----------
create extension if not exists pg_cron;
select cron.schedule('fluffcy-booking-jobs', '*/15 * * * *', 'select public.run_booking_jobs()');
