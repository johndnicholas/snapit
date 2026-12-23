-- Preserve shared company master records when their creator closes the account.
alter table public.companies
  alter column created_by drop not null;

alter table public.companies
  drop constraint if exists companies_created_by_fkey;

alter table public.companies
  add constraint companies_created_by_fkey
  foreign key (created_by) references public.profiles (id) on delete set null;
