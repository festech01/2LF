begin;
create table public.reconciliation_reviews (
 month_start date not null check(extract(day from month_start)=1),
 revision integer not null check(revision>0),
 worksheet jsonb not null,
 saved_at timestamptz not null default now(),
 saved_by uuid not null references public.staff(id),
 primary key(month_start,revision)
);
alter table public.reconciliation_reviews enable row level security;
revoke all on public.reconciliation_reviews from public,anon,authenticated;
grant select on public.reconciliation_reviews to authenticated;
create policy owner_reads_reconciliation on public.reconciliation_reviews for select to authenticated using(farm_private.admin_ok());

create function public.save_reconciliation(p_month date,p_revision integer,p_sheet jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare latest integer; versions jsonb; v jsonb; k text;
begin
 if not farm_private.admin_ok() then raise exception 'Owner only'; end if;
 if p_month is null or extract(day from p_month)<>1 or p_revision is null or p_revision<0
 or p_sheet is null or jsonb_typeof(p_sheet)<>'object' or octet_length(p_sheet::text)>2500000
 or not (p_sheet ?& array['versions','accounts','balances','transfer','note'])
 or jsonb_typeof(p_sheet->'accounts')<>'object' or jsonb_typeof(p_sheet->'versions')<>'object'
 or jsonb_typeof(p_sheet->'balances')<>'object' or jsonb_typeof(p_sheet->'note')<>'string'
 or length(p_sheet->>'note')>2000 then raise exception 'Invalid monthly worksheet'; end if;
 foreach k in array array['bank_open','cash_open','bank_actual','cash_actual'] loop
  v:=p_sheet->'balances'->k;
  if v is null or (v<>'null'::jsonb and (jsonb_typeof(v)<>'number' or v::text !~ '^-?[0-9]{1,13}([.][0-9]{1,2})?$' or (k like 'cash_%' and (v::text)::numeric<0))) then raise exception 'Invalid balance';end if;
 end loop;
 if jsonb_typeof(p_sheet->'transfer')<>'number' or (p_sheet->>'transfer') !~ '^-?[0-9]{1,13}([.][0-9]{1,2})?$' then raise exception 'Invalid transfer';end if;
 perform pg_advisory_xact_lock(hashtext('farm_reconciliation'),p_month-date '2000-01-01');
 select coalesce(max(revision),0) into latest from public.reconciliation_reviews where month_start=p_month;
 select coalesce(jsonb_object_agg(id::text,revision),'{}'::jsonb) into versions from public.farm_records where farm_date>=p_month and farm_date<p_month+interval '1 month' and kind in ('expense','sale') and not voided;
 if latest<>p_revision or versions<>p_sheet->'versions' then raise exception 'Reload the latest worksheet' using errcode='40001';end if;
 for k,v in select * from jsonb_each(p_sheet->'accounts') loop
  if not versions ? k or v not in ('"Bank"'::jsonb,'"Cash"'::jsonb,'"Unpaid"'::jsonb) then raise exception 'Invalid payment account';end if;
 end loop;
 insert into public.reconciliation_reviews(month_start,revision,worksheet,saved_by) values(p_month,latest+1,p_sheet,auth.uid());
 return latest+1;
end $$;
revoke all on function public.save_reconciliation(date,integer,jsonb) from public,anon;
grant execute on function public.save_reconciliation(date,integer,jsonb) to authenticated;
commit;
