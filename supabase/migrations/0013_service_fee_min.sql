-- Owner service fee: 10% with a minimum of €2 per booking (was 7%, no minimum).
-- Existing bookings keep the fee stored on them; only new requests use the new numbers.
insert into public.settings (key, value) values ('min_service_fee_eur', '2')
  on conflict (key) do update set value = excluded.value, updated_at = now();
update public.settings set value = '10', updated_at = now() where key = 'service_fee_pct';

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
  min_fee int := round(coalesce(public.setting_num('min_service_fee_eur'), 0) * 100);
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
  fee := greatest(round(sub * fee_pct / 100)::int, min_fee);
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
