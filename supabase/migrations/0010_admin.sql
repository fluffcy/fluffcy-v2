-- Fluffcy v2 — M8: admin audit log, refunds, listing reminders

-- Every admin action is recorded here (who, what, when).
create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
alter table public.admin_audit_log enable row level security;
create policy "audit: admins read" on public.admin_audit_log for select to authenticated using ((select public.is_admin()));
grant select on public.admin_audit_log to authenticated;
grant all on public.admin_audit_log to service_role;

-- Refunds made by an admin (money back to the owner, optionally taken back from the carer).
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  amount_cents int not null check (amount_cents >= 0),
  carer_deduction_cents int not null default 0 check (carer_deduction_cents >= 0),
  reason text check (char_length(reason) <= 1000),
  stripe_refund_id text,
  stripe_reversal_id text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index refunds_booking_idx on public.refunds (booking_id);
alter table public.refunds enable row level security;
create policy "refunds: admins read" on public.refunds for select to authenticated using ((select public.is_admin()));
create policy "refunds: parties read" on public.refunds for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id and (select auth.uid()) in (b.owner_id, b.provider_id)));
grant select on public.refunds to authenticated;
grant all on public.refunds to service_role;

-- Carers/vets who verified their email but haven't submitted a listing:
-- one reminder after 2 days, one after 5 days (each only once, only in their first 30 days).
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
      and p.created_at < now() - interval '2 days'
      and p.created_at > now() - interval '30 days'
      and not exists (select 1 from public.listings l where l.provider_id = p.id and l.status <> 'draft')
  )
  select c.id, c.first_name, c.kind from c
  where not exists (select 1 from public.email_log e where e.user_id = c.id and e.kind = c.kind);
$$;
revoke execute on function public.listing_reminder_candidates() from public, anon, authenticated;
grant execute on function public.listing_reminder_candidates() to service_role;
