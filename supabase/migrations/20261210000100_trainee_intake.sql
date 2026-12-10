begin;
create table public.trainee_intake (
 id uuid primary key default gen_random_uuid(),
 email text not null unique check(email=lower(trim(email)) and length(email)<=254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 business_name text not null check(length(trim(business_name)) between 1 and 120),
 access_kind text not null check(access_kind in ('Trial','Complimentary')),
 access_days integer not null check(access_days between 1 and 3650),
 revision integer not null default 1,
 created_at timestamptz not null default now()
);
alter table public.trainee_intake enable row level security;
revoke all on public.trainee_intake from public,anon,authenticated;
grant select,insert(email,business_name,access_kind,access_days),update(email,business_name,access_kind,access_days,revision) on public.trainee_intake to authenticated;
create policy platform_owner_intake on public.trainee_intake for all to authenticated using(farm_private.admin_ok()) with check(farm_private.admin_ok());
commit;
