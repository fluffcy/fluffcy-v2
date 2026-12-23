-- Does the carer have pets of their own at home? Shown on the listing and used by the search filter.
-- null = not answered yet (and always null for vets).
alter table public.listings add column if not exists has_own_pets boolean;
