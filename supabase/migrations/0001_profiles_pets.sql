-- Fluffcy v2 — M2: profiles + pets
-- Safe to read top to bottom. Every table has Row-Level Security (RLS) ON.

-- ---------- Types ----------
create type public.user_role as enum ('owner', 'carer', 'vet');
create type public.pet_species as enum ('dog', 'cat', 'bird', 'rabbit', 'other');
create type public.pet_size as enum ('small', 'medium', 'large');

-- ---------- Helpers ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- profiles (one per login) ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null,
  is_admin boolean not null default false,
  full_name text not null check (char_length(full_name) between 1 and 100),
  phone text check (char_length(phone) <= 30),
  avatar_path text,
  locale text not null default 'en' check (locale in ('en', 'el', 'ru')),
  stripe_account_id text unique,
  stripe_charges_enabled boolean not null default false,
  stripe_payouts_enabled boolean not null default false,
  suspended_at timestamptz,
  sharetribe_user_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Is the current user an admin? (security definer so it can be used inside policies)
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

-- Create the profile automatically when someone signs up.
-- Values come from the sign-up form (user metadata). is_admin can never be set this way.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := meta ->> 'role';
begin
  insert into public.profiles (id, role, full_name, phone, locale)
  values (
    new.id,
    case when r in ('owner', 'carer', 'vet') then r::public.user_role else 'owner'::public.user_role end,
    coalesce(nullif(left(trim(meta ->> 'full_name'), 100), ''), 'Fluffcy user'),
    nullif(left(trim(meta ->> 'phone'), 30), ''),
    case when meta ->> 'locale' in ('en', 'el', 'ru') then meta ->> 'locale' else 'en' end
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: admins read all" on public.profiles
  for select to authenticated using ((select public.is_admin()));
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Users may only change these columns themselves (role, is_admin, stripe_*, suspended_at are server/admin-only)
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_path, locale) on public.profiles to authenticated;

-- ---------- pets ----------
create table public.pets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  species public.pet_species not null,
  breed text check (char_length(breed) <= 80),
  birth_year int check (birth_year between 1980 and 2100),
  size public.pet_size,
  notes text check (char_length(notes) <= 2000),
  photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index pets_owner_id_idx on public.pets (owner_id);
create trigger pets_updated_at before update on public.pets
  for each row execute function public.set_updated_at();

alter table public.pets enable row level security;

create policy "pets: owner full access" on public.pets
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "pets: admins read all" on public.pets
  for select to authenticated using ((select public.is_admin()));

revoke all on public.pets from anon, authenticated;
grant select, insert, update, delete on public.pets to authenticated;
