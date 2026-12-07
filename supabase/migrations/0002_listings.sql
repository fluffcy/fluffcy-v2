-- Fluffcy v2 — M3: listings, photos, private location, availability, ID documents, storage buckets

-- Server (secret key) access to all app tables. New Supabase projects don't grant this automatically.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;

-- ---------- Types ----------
create type public.service_code as enum ('pet_sitting', 'dog_walking', 'grooming', 'boarding', 'pet_taxi', 'vet_services');
create type public.price_unit as enum ('visit', 'walk', 'session', 'night', 'trip', 'consultation');
create type public.listing_status as enum ('draft', 'pending_review', 'published', 'rejected', 'closed');
create type public.booking_mode as enum ('request_and_pay', 'enquiry_only');
create type public.id_doc_status as enum ('submitted', 'verified', 'rejected');

-- ---------- Service types (fixed list) ----------
create table public.service_types (
  code public.service_code primary key,
  audience public.user_role not null check (audience in ('carer', 'vet')),
  price_unit public.price_unit not null,
  sort_order int not null
);
insert into public.service_types (code, audience, price_unit, sort_order) values
  ('pet_sitting', 'carer', 'visit', 1),
  ('dog_walking', 'carer', 'walk', 2),
  ('grooming', 'carer', 'session', 3),
  ('boarding', 'carer', 'night', 4),
  ('pet_taxi', 'carer', 'trip', 5),
  ('vet_services', 'vet', 'consultation', 6);
alter table public.service_types enable row level security;
create policy "service types: everyone reads" on public.service_types for select to anon, authenticated using (true);
grant select on public.service_types to anon, authenticated;

-- ---------- Listings ----------
create table public.listings (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.profiles (id) on delete cascade,
  service_type public.service_code not null references public.service_types (code),
  title text not null default '' check (char_length(title) <= 80),
  description text not null default '' check (char_length(description) <= 5000),
  qualifications text not null default '' check (char_length(qualifications) <= 2000),
  price_cents int check (price_cents between 100 and 1000000),
  currency text not null default 'EUR' check (currency = 'EUR'),
  booking_mode public.booking_mode not null default 'request_and_pay',
  area text check (char_length(area) <= 80),
  lat_public double precision check (lat_public between 34.4 and 35.8),
  lng_public double precision check (lng_public between 32.2 and 34.7),
  default_weekdays smallint[] not null default '{0,1,2,3,4,5,6}' check (default_weekdays <@ '{0,1,2,3,4,5,6}'::smallint[]),
  daily_capacity int not null default 1 check (daily_capacity between 1 and 20),
  status public.listing_status not null default 'draft',
  rejection_reason text check (char_length(rejection_reason) <= 1000),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id),
  sharetribe_listing_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index listings_provider_idx on public.listings (provider_id);
create index listings_status_service_idx on public.listings (status, service_type);
create trigger listings_updated_at before update on public.listings
  for each row execute function public.set_updated_at();

-- Exact address: only the provider and admins can see it. The public map uses lat_public/lng_public (rounded).
create table public.listing_private (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  address text check (char_length(address) <= 300),
  lat double precision check (lat between 34.4 and 35.8),
  lng double precision check (lng between 32.2 and 34.7),
  updated_at timestamptz not null default now()
);

create table public.listing_photos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  storage_path text not null unique,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index listing_photos_listing_idx on public.listing_photos (listing_id, position);

-- Exceptions to the listing's default weekdays (e.g. a blocked holiday, or an extra open Sunday)
create table public.listing_availability (
  listing_id uuid not null references public.listings (id) on delete cascade,
  date date not null,
  status text not null check (status in ('open', 'blocked')),
  primary key (listing_id, date)
);

create table public.id_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique,
  status public.id_doc_status not null default 'submitted',
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index id_documents_user_idx on public.id_documents (user_id, created_at desc);

-- ---------- Helper functions ----------
create or replace function public.owns_listing(lid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.listings l where l.id = lid and l.provider_id = auth.uid());
$$;

create or replace function public.listing_visible(lid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.listings l
    where l.id = lid and (l.status = 'published' or l.provider_id = auth.uid() or public.is_admin())
  );
$$;

-- First name + member-since for public listing pages (profiles themselves stay private)
create or replace function public.public_profile(pid uuid)
returns table (first_name text, avatar_path text, member_since timestamptz)
language sql stable security definer set search_path = '' as $$
  select split_part(p.full_name, ' ', 1), p.avatar_path, p.created_at
  from public.profiles p where p.id = pid and p.suspended_at is null;
$$;
grant execute on function public.public_profile(uuid) to anon, authenticated;

-- ---------- Listing rules (enforced in the database, not just the website) ----------
create or replace function public.listings_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  adm boolean := public.is_admin();
  prole public.user_role;
  aud public.user_role;
begin
  -- Server/SQL-editor/imports (no logged-in user) are trusted.
  if uid is null then return new; end if;

  select role into prole from public.profiles where id = new.provider_id;
  select audience into aud from public.service_types where code = new.service_type;
  if prole is distinct from aud then
    raise exception 'This service type is not available for this account type';
  end if;
  if new.booking_mode = 'enquiry_only' and prole <> 'vet' then
    raise exception 'Enquiry-only listings are for vets';
  end if;

  if tg_op = 'INSERT' then
    if not adm and new.provider_id <> uid then raise exception 'Not allowed'; end if;
    if not adm then
      new.status := 'draft';
      new.reviewed_at := null; new.reviewed_by := null; new.rejection_reason := null; new.submitted_at := null;
    end if;
    return new;
  end if;

  -- UPDATE
  if adm then
    if new.status is distinct from old.status and new.status in ('published', 'rejected') then
      new.reviewed_at := now(); new.reviewed_by := uid;
    end if;
    return new;
  end if;

  if new.provider_id <> old.provider_id then raise exception 'Not allowed'; end if;
  new.reviewed_at := old.reviewed_at; new.reviewed_by := old.reviewed_by;
  new.sharetribe_listing_id := old.sharetribe_listing_id;

  if new.status is distinct from old.status then
    if not (
      (old.status in ('draft', 'rejected') and new.status = 'pending_review') or
      (old.status = 'pending_review' and new.status = 'draft') or
      (old.status = 'published' and new.status = 'closed') or
      (old.status = 'closed' and new.status = 'published')
    ) then
      raise exception 'Status change not allowed';
    end if;
    if new.status = 'pending_review' then
      new.submitted_at := now(); new.rejection_reason := null;
    end if;
  else
    new.rejection_reason := old.rejection_reason;
  end if;
  return new;
end $$;

create trigger listings_guard before insert or update on public.listings
  for each row execute function public.listings_guard();

-- ---------- Row-Level Security ----------
alter table public.listings enable row level security;
create policy "listings: public reads published" on public.listings for select to anon, authenticated using (status = 'published');
create policy "listings: provider reads own" on public.listings for select to authenticated using (provider_id = (select auth.uid()));
create policy "listings: admins read all" on public.listings for select to authenticated using ((select public.is_admin()));
create policy "listings: provider creates" on public.listings for insert to authenticated with check (provider_id = (select auth.uid()));
create policy "listings: provider updates own" on public.listings for update to authenticated
  using (provider_id = (select auth.uid())) with check (provider_id = (select auth.uid()));
create policy "listings: admins update" on public.listings for update to authenticated using ((select public.is_admin()));
create policy "listings: provider deletes own drafts" on public.listings for delete to authenticated
  using (provider_id = (select auth.uid()) and status in ('draft', 'rejected'));
create policy "listings: admins delete" on public.listings for delete to authenticated using ((select public.is_admin()));
grant select on public.listings to anon;
grant select, insert, update, delete on public.listings to authenticated;

alter table public.listing_private enable row level security;
create policy "listing_private: provider all" on public.listing_private for all to authenticated
  using (public.owns_listing(listing_id)) with check (public.owns_listing(listing_id));
create policy "listing_private: admins read" on public.listing_private for select to authenticated using ((select public.is_admin()));
grant select, insert, update, delete on public.listing_private to authenticated;

alter table public.listing_photos enable row level security;
create policy "listing_photos: visible with listing" on public.listing_photos for select to anon, authenticated
  using (public.listing_visible(listing_id));
create policy "listing_photos: provider manages" on public.listing_photos for all to authenticated
  using (public.owns_listing(listing_id))
  with check (public.owns_listing(listing_id) and storage_path like (auth.uid()::text || '/%'));
grant select on public.listing_photos to anon;
grant select, insert, update, delete on public.listing_photos to authenticated;

alter table public.listing_availability enable row level security;
create policy "availability: visible with listing" on public.listing_availability for select to anon, authenticated
  using (public.listing_visible(listing_id));
create policy "availability: provider manages" on public.listing_availability for all to authenticated
  using (public.owns_listing(listing_id)) with check (public.owns_listing(listing_id));
grant select on public.listing_availability to anon;
grant select, insert, update, delete on public.listing_availability to authenticated;

alter table public.id_documents enable row level security;
create policy "id_documents: user reads own" on public.id_documents for select to authenticated using (user_id = (select auth.uid()));
create policy "id_documents: admins read" on public.id_documents for select to authenticated using ((select public.is_admin()));
create policy "id_documents: user uploads own" on public.id_documents for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'submitted' and storage_path like (auth.uid()::text || '/%'));
create policy "id_documents: admins update" on public.id_documents for update to authenticated using ((select public.is_admin()));
grant select, insert, update on public.id_documents to authenticated;

-- ---------- Storage buckets ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('listing-photos', 'listing-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('id-documents', 'id-documents', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

-- Files live under "<user id>/..." so each user can only write their own folder.
create policy "listing-photos: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "listing-photos: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "id-documents: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'id-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "id-documents: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'id-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "id-documents: admins read" on storage.objects for select to authenticated
  using (bucket_id = 'id-documents' and (select public.is_admin()));
