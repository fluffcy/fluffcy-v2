-- Pet care questionnaire: carers answer it once (with their first listing), admins read it when reviewing.
create table public.carer_questionnaires (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  answers jsonb not null,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger carer_questionnaires_updated_at before update on public.carer_questionnaires
  for each row execute function public.set_updated_at();

alter table public.carer_questionnaires enable row level security;

create policy "questionnaire: own read" on public.carer_questionnaires for select to authenticated
  using (user_id = (select auth.uid()));
create policy "questionnaire: own insert" on public.carer_questionnaires for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "questionnaire: own update" on public.carer_questionnaires for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "questionnaire: admins read" on public.carer_questionnaires for select to authenticated
  using ((select public.is_admin()));

grant select, insert, update on public.carer_questionnaires to authenticated;
grant all on public.carer_questionnaires to service_role;
