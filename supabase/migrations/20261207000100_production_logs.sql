begin;
create table public.bsf_stage_log (
 id uuid primary key, farm_date date not null, stage text not null check(stage in ('Eggs','Neonates','Larvae')),
 source_id uuid references public.bsf_stage_log, batch text not null check(length(trim(batch)) between 1 and 60),
 weight numeric(15,4) not null check(weight between 0.0001 and 999999999), unit text not null check(unit in ('g','kg')),
 insect_count bigint check(insect_count between 0 and 999999999999), notes text not null default '' check(length(notes)<=2000),
 worker uuid not null default auth.uid() references public.staff, created_at timestamptz not null default now(),
 check ((stage='Eggs')=(source_id is null))
);
create unique index bsf_collection_code on public.bsf_stage_log(lower(batch)) where stage='Eggs';
create index bsf_stage_origin on public.bsf_stage_log(source_id);
create index bsf_stage_date on public.bsf_stage_log(farm_date);
create table public.poultry_day_log (
 id uuid primary key, farm_date date not null, flock text not null check(flock in ('Noilers','Layers')),
 opening integer not null check(opening between 0 and 9999999), added integer not null check(added between 0 and 9999999),
 departed integer not null check(departed between 0 and 9999999), deaths integer not null check(deaths between 0 and 9999999),
 closing integer generated always as (opening+added-departed-deaths) stored check(closing>=0),
 hens integer not null check(hens>=0 and hens<=opening+added), eggs integer not null check(eggs between 0 and 99999999),
 notes text not null default '' check(length(notes)<=2000), worker uuid not null default auth.uid() references public.staff,
 created_at timestamptz not null default now(), unique(flock,farm_date),check(hens>0 or eggs=0)
);
create function farm_private.check_stage_origin() returns trigger language plpgsql set search_path='' as $$
declare src public.bsf_stage_log;
begin
 if new.source_id is not null then
  select * into src from public.bsf_stage_log where id=new.source_id;
  if src.id is null or src.stage<>(case when new.stage='Neonates' then 'Eggs' else 'Neonates' end) or src.farm_date>new.farm_date then
   raise exception 'Choose an earlier or same day record for the preceding stage';end if;
  new.batch:=src.batch;
 end if;
 return new;
end $$;
create trigger stage_origin before insert on public.bsf_stage_log for each row execute function farm_private.check_stage_origin();
create function farm_private.check_flock_day() returns trigger language plpgsql set search_path='' as $$
declare previous_count integer; next_count integer;
begin
 perform pg_advisory_xact_lock(hashtext('daily_poultry'),hashtext(new.flock));
 select closing into previous_count from public.poultry_day_log where flock=new.flock and farm_date=new.farm_date-1;
 select opening into next_count from public.poultry_day_log where flock=new.flock and farm_date=new.farm_date+1;
 if previous_count<>new.opening or next_count<>(new.opening+new.added-new.departed-new.deaths) then
 raise exception 'Opening and closing counts must agree on consecutive days';end if;
 return new;
end $$;
create trigger flock_continuity before insert on public.poultry_day_log for each row execute function farm_private.check_flock_day();
alter table public.bsf_stage_log enable row level security;
alter table public.poultry_day_log enable row level security;
revoke all on public.bsf_stage_log,public.poultry_day_log from public,anon,authenticated;
grant select on public.bsf_stage_log,public.poultry_day_log to authenticated;
grant insert(id,farm_date,stage,source_id,batch,weight,unit,insect_count,notes) on public.bsf_stage_log to authenticated;
grant insert(id,farm_date,flock,opening,added,departed,deaths,hens,eggs,notes) on public.poultry_day_log to authenticated;
create policy bsf_view on public.bsf_stage_log for select to authenticated using (farm_private.can_log('BSF'));
create policy bsf_submit on public.bsf_stage_log for insert to authenticated with check(farm_private.can_log('BSF') and worker=auth.uid() and farm_date<=(now() at time zone 'Africa/Lagos')::date);
create policy flock_view on public.poultry_day_log for select to authenticated using(farm_private.can_log('Poultry'));
create policy flock_submit on public.poultry_day_log for insert to authenticated with check(farm_private.can_log('Poultry') and worker=auth.uid() and farm_date<=(now() at time zone 'Africa/Lagos')::date);
commit;
