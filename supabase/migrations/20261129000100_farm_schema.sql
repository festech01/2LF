-- 2LF Integrated Farms. Run once in a fresh Supabase project, PostgreSQL 15+.
begin;
create schema farm_private;
revoke all on schema farm_private from public;
create type public.farm_role as enum ('super_admin','unit_worker');
create type public.record_kind as enum ('expense','sale','feed_used','harvest','mortality');

create table public.farm_units (
  code text primary key,
  name text unique not null,
  is_production boolean not null
);
insert into public.farm_units values
('BSF','Black Soldier Fly',true),('Poultry','Poultry',true),
('Fishery','Fishery',true),('Piggery','Piggery',true),('Store','Store',false);

create table public.staff (
  id uuid primary key references auth.users(id) on delete restrict,
  display_name text not null check (length(trim(display_name)) between 1 and 120),
  role public.farm_role not null default 'unit_worker',
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.staff_units (
  staff_id uuid references public.staff on delete restrict,
  unit_code text references public.farm_units on delete restrict,
  primary key(staff_id, unit_code)
);
create table public.farm_records (
  id uuid primary key default gen_random_uuid(),
  client_entry_id uuid not null,
  submitted_by uuid not null default auth.uid() references public.staff,
  submitted_at timestamptz not null default now(),
  farm_date date not null,
  unit_code text not null references public.farm_units,
  kind public.record_kind not null,
  item text not null check(length(trim(item)) between 1 and 160),
  amount_ngn numeric(16,2) check(amount_ngn > 0 and amount_ngn <> 'NaN'::numeric),
  quantity numeric(16,3) check(quantity > 0 and quantity <> 'NaN'::numeric),
  uom text check(uom in ('kg','g','litre','head','egg','tray','bag','piece')),
  note text not null default '' check(length(note)<=4000),
  entry_method text not null default 'manual' check(entry_method in ('manual','ai_reviewed')),
  voided boolean not null default false,
  revision integer not null default 1,
  correction_reason text,
  unique(submitted_by,client_entry_id),
  check ((kind in ('expense','sale')) = (amount_ngn is not null)),
  check ((quantity is null) = (uom is null)),
  check (kind in ('expense','sale') or quantity is not null),
  check (kind <> 'mortality' or (uom='head' and quantity=trunc(quantity)))
);
create index farm_records_date on public.farm_records(farm_date);
create index farm_records_unit_date on public.farm_records(unit_code,farm_date);
create index farm_records_staff_date on public.farm_records(submitted_by,farm_date);

create table public.record_changes (
  record_id uuid references public.farm_records,
  revision integer not null,
  changed_by uuid not null references public.staff,
  changed_at timestamptz not null default now(),
  reason text not null,
  before_row jsonb not null,
  after_row jsonb not null,
  primary key(record_id,revision)
);
create table public.investor_reports (
  id uuid primary key default gen_random_uuid(),
  month_start date not null check(extract(day from month_start)=1),
  metrics_snapshot jsonb not null check(jsonb_typeof(metrics_snapshot)='object'),
  narrative text not null check(length(trim(narrative))>0),
  model_name text not null,
  generated_by uuid not null references public.staff,
  generated_at timestamptz not null default now()
);
create index investor_reports_month on public.investor_reports(month_start,generated_at desc);

-- Private helpers look up the current account without recursive staff policies.
create function farm_private.admin_ok() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.staff where id=auth.uid() and active and role='super_admin');
$$;
create function farm_private.can_log(unit text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.staff s where s.id=auth.uid() and s.active
   and (s.role='super_admin' or exists(select from public.staff_units u
   where u.staff_id=s.id and u.unit_code=unit)));
$$;
revoke all on all functions in schema farm_private from public,anon,authenticated;
grant usage on schema farm_private to authenticated;
grant execute on function farm_private.admin_ok(),farm_private.can_log(text) to authenticated;

-- Every correction must supply the revision it was based on plus one.
create function farm_private.record_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not farm_private.admin_ok() then raise exception 'Active founder required'; end if;
  if new.revision <> old.revision + 1 then raise exception 'Reload the latest revision'; end if;
  if coalesce(length(trim(new.correction_reason)),0) not between 1 and 1000 then
    raise exception 'Enter a correction reason'; end if;
  insert into public.record_changes(record_id,revision,changed_by,reason,before_row,after_row)
    values(old.id,new.revision,auth.uid(),new.correction_reason,to_jsonb(old),to_jsonb(new));
  return new;
end;
$$;
revoke all on function farm_private.record_change() from public,anon,authenticated;
create trigger record_change after update on public.farm_records
for each row execute function farm_private.record_change();

alter table public.staff enable row level security;
alter table public.staff_units enable row level security;
alter table public.farm_units enable row level security;
alter table public.farm_records enable row level security;
alter table public.record_changes enable row level security;
alter table public.investor_reports enable row level security;
revoke all on public.staff,public.staff_units,public.farm_units,public.farm_records,
 public.record_changes,public.investor_reports from public,anon,authenticated;
grant select on public.staff,public.staff_units,public.farm_units,public.farm_records,
 public.record_changes,public.investor_reports to authenticated;
grant insert(client_entry_id,farm_date,unit_code,kind,item,amount_ngn,quantity,uom,note,entry_method)
 on public.farm_records to authenticated;
grant update(farm_date,unit_code,kind,item,amount_ngn,quantity,uom,note,voided,revision,correction_reason)
 on public.farm_records to authenticated;
create policy staff_read on public.staff for select to authenticated
 using(id=auth.uid() or (select farm_private.admin_ok()));
create policy assignments_read on public.staff_units for select to authenticated
 using ((staff_id=auth.uid() and farm_private.can_log(unit_code)) or (select farm_private.admin_ok()));
create policy units_read on public.farm_units for select to authenticated
 using(farm_private.can_log(code));
create policy records_read on public.farm_records for select to authenticated
 using((select farm_private.admin_ok()));
create policy records_insert on public.farm_records for insert to authenticated
 with check(submitted_by=auth.uid() and farm_private.can_log(unit_code));
create policy records_edit on public.farm_records for update to authenticated
 using((select farm_private.admin_ok())) with check((select farm_private.admin_ok()));
create policy audit_read on public.record_changes for select to authenticated using((select farm_private.admin_ok()));
create policy reports_read on public.investor_reports for select to authenticated using((select farm_private.admin_ok()));

-- Privileged routes re-check the authenticated caller before using server credentials.
grant select,insert,update on public.staff to service_role;
grant select,insert,delete on public.staff_units to service_role;
grant select,insert on public.investor_reports to service_role;

create view public.unit_month_totals with (security_invoker=true) as
select date_trunc('month',farm_date::timestamp)::date as month_start, unit_code,
 coalesce(sum(amount_ngn) filter(where kind='sale'),0) as revenue_ngn,
 coalesce(sum(amount_ngn) filter(where kind='expense'),0) as expenses_ngn
from public.farm_records where not voided group by 1,2;
revoke all on public.unit_month_totals from public,anon,authenticated;
grant select on public.unit_month_totals to authenticated;

alter publication supabase_realtime add table public.farm_records;
commit;
