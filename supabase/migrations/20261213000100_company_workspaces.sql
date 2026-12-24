alter table public.trainee_intake add column owner_id uuid unique references auth.users(id),
 add column activated_at timestamptz,add column invited_at timestamptz,add column expires_at timestamptz;
create function farm_private.protect_company() returns trigger language plpgsql set search_path='' as $$
begin
 if new.email<>old.email then
  if old.owner_id is not null then raise exception 'Cannot reassign activated workspace';end if;
  new.invited_at:=null;
 end if;
 new.expires_at:=new.activated_at+make_interval(days=>new.access_days);
 return new;
end $$;
create trigger protect_company before update on public.trainee_intake for each row execute function farm_private.protect_company();
CREATE OR REPLACE FUNCTION public.is_platform_owner()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select from farm_private.company_owner o join public.staff s on s.id=o.user_id
 where s.id=auth.uid() and s.role='super_admin' and s.active)
$function$
;
revoke all on function public.is_platform_owner() from public,anon;
grant execute on function public.is_platform_owner() to authenticated;
alter policy platform_owner_intake on public.trainee_intake using ((select public.is_platform_owner())) with check ((select public.is_platform_owner()));
alter table public.staff add column company_id uuid not null default '00000000-0000-0000-0000-000000000000';
create function farm_private.current_company() returns uuid language sql stable security definer set search_path='' as $$
 select s.company_id from public.staff s where s.id=auth.uid() and s.active and
 (s.company_id='00000000-0000-0000-0000-000000000000' or exists(select from public.trainee_intake t where t.id=s.company_id and t.expires_at>now()))
$$;
revoke all on function farm_private.current_company() from public,anon;
grant execute on function farm_private.current_company() to authenticated;
create or replace function farm_private.admin_ok() returns boolean language sql stable security definer set search_path='' as $$
 select public.is_platform_owner() or exists(select from public.trainee_intake where id=farm_private.current_company() and owner_id=auth.uid())
$$;
do $$
declare tbl text;
begin
 foreach tbl in array array['staff','farm_units','staff_units','farm_records','record_changes','investor_reports','bsf_batches','farm_transfers','bsf_stage_log','poultry_day_log','workspace_brand','reconciliation_reviews','farm_notices'] loop
  if tbl<>'staff' then
   execute format('alter table public.%I add column company_id uuid not null default %L',tbl,'00000000-0000-0000-0000-000000000000');
  end if;
  execute format('alter table public.%I alter column company_id set default farm_private.current_company()',tbl);
  execute format('create policy same_company on public.%I as restrictive for all to authenticated
   using (company_id=(select farm_private.current_company())) with check (company_id=(select farm_private.current_company()))',tbl);
  execute format('create policy original_public on public.%I as restrictive for select to anon using (company_id=%L)',tbl,'00000000-0000-0000-0000-000000000000');
 end loop;
end $$;
alter table public.staff_units drop constraint staff_units_unit_code_fkey;
alter table public.farm_records drop constraint farm_records_unit_code_fkey,drop constraint farm_records_batch_code_fkey;
alter table public.farm_transfers drop constraint farm_transfers_source_fkey,drop constraint farm_transfers_destination_fkey;
alter table public.farm_units drop constraint farm_units_pkey,drop constraint farm_units_name_key,add primary key(company_id,code),add unique(company_id,name);
alter table public.bsf_batches drop constraint bsf_batches_pkey,add primary key(company_id,code);
alter table public.staff_units add foreign key(company_id,unit_code) references public.farm_units(company_id,code);
alter table public.farm_records add foreign key(company_id,unit_code) references public.farm_units(company_id,code),add foreign key(company_id,batch_code) references public.bsf_batches(company_id,code);
alter table public.farm_transfers add foreign key(company_id,source) references public.farm_units(company_id,code),add foreign key(company_id,destination) references public.farm_units(company_id,code);
alter table public.workspace_brand drop constraint workspace_brand_pkey,add primary key(company_id,id);
alter table public.poultry_day_log drop constraint poultry_day_log_flock_farm_date_key,add unique(company_id,flock,farm_date);
alter table public.reconciliation_reviews drop constraint reconciliation_reviews_pkey,add primary key(company_id,month_start,revision);
drop index public.bsf_collection_code;
create unique index bsf_collection_code on public.bsf_stage_log(company_id,lower(batch)) where stage='Eggs';
create index farm_records_company_date on public.farm_records(company_id,farm_date);
create index staff_company on public.staff(company_id);
create or replace view public.farm_stock with (security_invoker=true) as
 SELECT unit_code,
    item,
    uom,
    sum(qty) AS available
   FROM ( SELECT farm_records.unit_code,
            lower(TRIM(BOTH FROM farm_records.item)) AS item,
            farm_records.uom,
                CASE
                    WHEN (farm_records.kind = ANY (ARRAY['sale'::record_kind, 'feed_used'::record_kind, 'mortality'::record_kind])) THEN (- farm_records.quantity)
                    ELSE farm_records.quantity
                END AS qty
           FROM farm_records
          WHERE company_id=farm_private.current_company() and ((NOT farm_records.voided) AND (farm_records.quantity IS NOT NULL) AND ((farm_records.kind <> 'expense'::record_kind) OR (farm_records.uom <> 'service'::text)))
        UNION ALL
         SELECT farm_transfers.source,
            lower(TRIM(BOTH FROM farm_transfers.item)) AS lower,
            farm_transfers.uom,
            (- farm_transfers.quantity)
           FROM farm_transfers where company_id=farm_private.current_company()
        UNION ALL
         SELECT farm_transfers.destination,
            lower(TRIM(BOTH FROM farm_transfers.item)) AS lower,
            farm_transfers.uom,
            farm_transfers.quantity
           FROM farm_transfers where company_id=farm_private.current_company()) s
  GROUP BY unit_code, item, uom;
CREATE OR REPLACE FUNCTION farm_private.can_log(unit text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select farm_private.admin_ok() or exists(select from public.staff s join public.staff_units u on s.id=u.staff_id
 where s.company_id=farm_private.current_company() and s.id=auth.uid() and s.active and s.role='unit_worker' and u.unit_code=unit)
$function$
;
CREATE OR REPLACE FUNCTION public.create_farm_section(p_name text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  label text := trim(regexp_replace(p_name, '[[:space:]]+', ' ', 'g'));
begin
  if not farm_private.admin_ok() then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  if label is null or label !~ '^[[:alpha:]][[:alnum:] &()-]{1,47}$' then
    raise exception 'Invalid section name' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtext(lower(label)));
  if exists(select from public.farm_units where company_id=farm_private.current_company() and lower(label) in (lower(code),lower(name))) then
    raise exception 'Section exists' using errcode='23505';
  end if;
  insert into public.farm_units(code,name,is_production) values(label,label,true);
  return label;
end $function$
;
CREATE OR REPLACE FUNCTION public.read_farm_receipt(p_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jpeg from farm_private.receipts where record_id=p_id and farm_private.admin_ok() and exists(select from public.farm_records where id=p_id and company_id=farm_private.current_company())
$function$
;
CREATE OR REPLACE FUNCTION public.submit_farm_activity(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare rid uuid; receipt text:=nullif(p->>'receipt',''); batch text:=nullif(p->>'batch_code','');
begin
 if not farm_private.can_log(p->>'unit_code') then raise exception 'Unit access denied';end if;
 if receipt is not null and (length(receipt)>650000 or receipt !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/=]+$') then raise exception 'Invalid receipt image';end if;
 if batch is not null and not exists(select from public.bsf_batches b where b.company_id=farm_private.current_company() and b.code=batch and b.started_on<=(p->>'farm_date')::date) then raise exception 'Batch start date follows activity';end if;
 insert into public.farm_records(client_entry_id,submitted_by,farm_date,unit_code,kind,item,quantity,uom,supplier,unit_price_ngn,amount_ngn,note,batch_code,has_receipt)
 values((p->>'client_entry_id')::uuid,auth.uid(),(p->>'farm_date')::date,p->>'unit_code',(p->>'kind')::public.record_kind,p->>'item',(p->>'quantity')::numeric,p->>'uom',p->>'supplier',(p->>'unit_price_ngn')::numeric,(p->>'amount_ngn')::numeric,coalesce(p->>'note',''),batch,receipt is not null)
 on conflict(submitted_by,client_entry_id) do nothing returning id into rid;
 if rid is null then select id into rid from public.farm_records where submitted_by=auth.uid() and client_entry_id=(p->>'client_entry_id')::uuid;
 elsif receipt is not null then insert into farm_private.receipts values(rid,receipt);end if;
 return rid;
end $function$
;
CREATE OR REPLACE FUNCTION public.save_reconciliation(p_month date, p_revision integer, p_sheet jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 select coalesce(max(revision),0) into latest from public.reconciliation_reviews where company_id=farm_private.current_company() and month_start=p_month;
 select coalesce(jsonb_object_agg(id::text,revision),'{}'::jsonb) into versions from public.farm_records where company_id=farm_private.current_company() and farm_date>=p_month and farm_date<p_month+interval '1 month' and kind in ('expense','sale') and not voided;
 if latest<>p_revision or versions<>p_sheet->'versions' then raise exception 'Reload the latest worksheet' using errcode='40001';end if;
 for k,v in select * from jsonb_each(p_sheet->'accounts') loop
  if not versions ? k or v not in ('"Bank"'::jsonb,'"Cash"'::jsonb,'"Unpaid"'::jsonb) then raise exception 'Invalid payment account';end if;
 end loop;
 insert into public.reconciliation_reviews(month_start,revision,worksheet,saved_by) values(p_month,latest+1,p_sheet,auth.uid());
 return latest+1;
end $function$
;
CREATE OR REPLACE FUNCTION public.configure_worker(p_id uuid, p_name text, p_units text[], p_active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not farm_private.admin_ok() then raise exception 'Owner access required'; end if;
 if p_id=auth.uid() or not exists(select from public.staff where id=p_id and company_id=farm_private.current_company() and role='unit_worker') then raise exception 'Worker account required'; end if;
 if coalesce(cardinality(p_units),0)=0 then raise exception 'Assign a farm unit'; end if;
 update public.staff set display_name=p_name,active=p_active where id=p_id;
 delete from public.staff_units where staff_id=p_id;
 insert into public.staff_units(staff_id,unit_code) select p_id,unnest(p_units);
end;
$function$
;
create function public.open_company() returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); company public.trainee_intake; tenant uuid;
begin
 select company_id into tenant from public.staff where id=uid;
 if tenant is null then
  select t.* into company from public.trainee_intake t join auth.users u on lower(u.email)=t.email
   where u.id=uid and u.email_confirmed_at is not null and t.owner_id is null and t.invited_at is not null for update of t;
  if found then
   tenant:=company.id;
   update public.trainee_intake set owner_id=uid,activated_at=now(),revision=revision+1 where id=tenant;
   insert into public.staff(id,display_name,role,active,company_id) values(uid,company.business_name,'super_admin',true,tenant);
   insert into public.workspace_brand(id,name,images,company_id) values(1,left(company.business_name,80),'{}',tenant);
   insert into public.farm_units(code,name,is_production,company_id)
    select code,name,is_production,tenant from public.farm_units where company_id='00000000-0000-0000-0000-000000000000'
     and code in ('BSF','Poultry','Fishery','Piggery','Agriculture','Store');
  else
   select company_id into tenant from public.staff where id=uid;
  end if;
 end if;
 select * into company from public.trainee_intake where id=tenant;
 return jsonb_build_object('platform',public.is_platform_owner(),'expired',coalesce(company.expires_at<=now(),false),
 'unassigned',tenant is null,'plan',coalesce(to_jsonb(company)->>'plan','Normal'),'expires',company.expires_at,'needs_password',coalesce((select encrypted_password is null or encrypted_password='' from auth.users where id=uid),false)
 and coalesce(company.owner_id=uid,false));
end $$;
revoke all on function public.open_company() from public,anon;
grant execute on function public.open_company() to authenticated;

create function public.prepare_company_invite(p_id uuid,p_revision int) returns text language plpgsql security definer set search_path='' as $$
declare target text;
begin
 if not public.is_platform_owner() then raise exception 'Platform owner only' using errcode='42501';end if;
 update public.trainee_intake t set invited_at=now() where t.id=p_id and t.revision=p_revision and t.owner_id is null
 and not exists(select from auth.users u join public.staff s on s.id=u.id where lower(u.email)=t.email)
 returning email into target;
 return target;
end $$;
revoke all on function public.prepare_company_invite(uuid,int) from public,anon;
grant execute on function public.prepare_company_invite(uuid,int) to authenticated;

create function public.enrol_new_worker(p_owner uuid,p_id uuid,p_name text,p_units text[],p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
declare tenant uuid;
begin
 select company_id into tenant from public.staff s where s.id=p_owner and s.active and s.role='super_admin'
 and (exists(select from farm_private.company_owner where user_id=p_owner)
 or exists(select from public.trainee_intake where owner_id=p_owner and id=s.company_id and expires_at>now()));
 if tenant is null or coalesce(cardinality(p_units),0)=0 or exists(
  select from auth.users u join public.trainee_intake t on t.email=lower(u.email) where u.id=p_id)
 then raise exception 'Invalid worker registration';end if;
 insert into public.staff(id,display_name,role,active,company_id) values(p_id,p_name,'unit_worker',p_active,tenant);
 insert into public.staff_units(staff_id,unit_code,company_id) select p_id,unnest(p_units),tenant;
end $$;
revoke all on function public.enrol_new_worker(uuid,uuid,text,text[],boolean) from public,anon,authenticated;
grant execute on function public.enrol_new_worker(uuid,uuid,text,text[],boolean) to service_role;
create function public.worker_email_available(p_email text) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from public.trainee_intake where email=lower(trim(p_email)))
$$;
revoke all on function public.worker_email_available(text) from public,anon,authenticated;
grant execute on function public.worker_email_available(text) to service_role;
