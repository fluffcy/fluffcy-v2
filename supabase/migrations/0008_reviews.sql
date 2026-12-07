-- Fluffcy v2 — M7: reviews after completed bookings (both directions)

create type public.review_direction as enum ('owner_to_provider', 'provider_to_owner');

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  subject_id uuid not null references public.profiles (id) on delete cascade,
  direction public.review_direction not null,
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 2000),
  created_at timestamptz not null default now(),
  unique (booking_id, author_id)
);
create index reviews_listing_idx on public.reviews (listing_id, created_at desc) where direction = 'owner_to_provider';
create index reviews_subject_idx on public.reviews (subject_id, direction);

alter table public.reviews enable row level security;
-- Owners' reviews of carers/vets are public (shown on listings).
create policy "reviews: public reads owner reviews" on public.reviews for select to anon, authenticated
  using (direction = 'owner_to_provider');
-- Carers' reviews of owners: visible to the two people in the booking.
create policy "reviews: parties read" on public.reviews for select to authenticated
  using ((select auth.uid()) in (author_id, subject_id));
create policy "reviews: admins read" on public.reviews for select to authenticated using ((select public.is_admin()));
create policy "reviews: admins delete" on public.reviews for delete to authenticated using ((select public.is_admin()));
grant select on public.reviews to anon, authenticated;
grant delete on public.reviews to authenticated;
grant all on public.reviews to service_role;

-- Write a review (the only way to create one). Allowed once per person per booking,
-- within 14 days after the booking is completed.
create or replace function public.submit_review(bid uuid, p_rating int, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  b record;
  rid uuid;
begin
  select * into b from public.bookings where id = bid;
  if b is null or uid is null or uid not in (b.owner_id, b.provider_id) then raise exception 'Not allowed'; end if;
  if b.status <> 'completed' then raise exception 'You can review once the booking is completed'; end if;
  if b.completed_at < now() - interval '14 days' then raise exception 'The review period has ended'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'Invalid rating'; end if;
  if exists (select 1 from public.reviews where booking_id = bid and author_id = uid) then raise exception 'Already reviewed'; end if;

  insert into public.reviews (booking_id, listing_id, author_id, subject_id, direction, rating, body)
  values (
    bid, b.listing_id, uid,
    case when uid = b.owner_id then b.provider_id else b.owner_id end,
    case when uid = b.owner_id then 'owner_to_provider'::public.review_direction else 'provider_to_owner'::public.review_direction end,
    p_rating, left(trim(coalesce(p_body, '')), 2000)
  ) returning id into rid;
  perform public.booking_note(bid, 'reviewed');
  return rid;
end $$;
grant execute on function public.submit_review(uuid, int, text) to authenticated;

-- Star summaries (public, numbers only).
create or replace function public.listing_ratings(ids uuid[])
returns table (listing_id uuid, avg_rating numeric, review_count int)
language sql stable security definer set search_path = '' as $$
  select r.listing_id, round(avg(r.rating)::numeric, 1), count(*)::int
  from public.reviews r
  where r.listing_id = any (ids) and r.direction = 'owner_to_provider'
  group by r.listing_id;
$$;

create or replace function public.provider_rating(pid uuid)
returns table (avg_rating numeric, review_count int)
language sql stable security definer set search_path = '' as $$
  select round(avg(r.rating)::numeric, 1), count(*)::int
  from public.reviews r where r.subject_id = pid and r.direction = 'owner_to_provider';
$$;

-- How carers rated an owner (helps carers decide on a request). Only for logged-in carers/vets.
create or replace function public.owner_rating(oid uuid)
returns table (avg_rating numeric, review_count int)
language sql stable security definer set search_path = '' as $$
  select round(avg(r.rating)::numeric, 1), count(*)::int
  from public.reviews r
  where r.subject_id = oid and r.direction = 'provider_to_owner'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('carer', 'vet'));
$$;

-- Reviews shown on a listing, with the author's first name only.
create or replace function public.listing_reviews(lid uuid, max_rows int default 50)
returns table (id uuid, rating smallint, body text, created_at timestamptz, author_first_name text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.rating, r.body, r.created_at, split_part(p.full_name, ' ', 1)
  from public.reviews r join public.profiles p on p.id = r.author_id
  where r.listing_id = lid and r.direction = 'owner_to_provider'
  order by r.created_at desc
  limit least(max_rows, 200);
$$;

grant execute on function public.listing_ratings(uuid[]) to anon, authenticated;
grant execute on function public.provider_rating(uuid) to anon, authenticated;
grant execute on function public.listing_reviews(uuid, int) to anon, authenticated;
grant execute on function public.owner_rating(uuid) to authenticated;
