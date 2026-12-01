begin;
create table public.bsf_batches (
 code text primary key check (length(trim(code)) between 1 and 60),
 started_on date not null, notes text not null default '' check(length(notes)<=2000)
);
alter table public.bsf_batches enable row level security;
revoke all on public.bsf_batches from public,anon,authenticated;
grant select,insert on public.bsf_batches to authenticated;
create policy batch_read on public.bsf_batches for select to authenticated using(farm_private.can_log('BSF'));
create policy batch_create on public.bsf_batches for insert to authenticated with check(farm_private.admin_ok());
alter table public.farm_records add column batch_code text references public.bsf_batches(code),
 add column has_receipt boolean not null default false,
 add check(batch_code is null or unit_code='BSF');
create table farm_private.receipts(record_id uuid primary key references public.farm_records, jpeg text not null);
revoke all on farm_private.receipts from public,anon,authenticated;
create function public.read_farm_receipt(p_id uuid) returns text language sql stable security definer set search_path='' as $$
 select jpeg from farm_private.receipts where record_id=p_id and farm_private.admin_ok()
$$;
create function public.submit_farm_activity(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid; receipt text:=nullif(p->>'receipt',''); batch text:=nullif(p->>'batch_code','');
begin
 if not farm_private.can_log(p->>'unit_code') then raise exception 'Unit access denied';end if;
 if receipt is not null and (length(receipt)>650000 or receipt !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/=]+$') then raise exception 'Invalid receipt image';end if;
 if batch is not null and not exists(select from public.bsf_batches b where b.code=batch and b.started_on<=(p->>'farm_date')::date) then raise exception 'Batch start date follows activity';end if;
 insert into public.farm_records(client_entry_id,submitted_by,farm_date,unit_code,kind,item,quantity,uom,supplier,unit_price_ngn,amount_ngn,note,batch_code,has_receipt)
 values((p->>'client_entry_id')::uuid,auth.uid(),(p->>'farm_date')::date,p->>'unit_code',(p->>'kind')::public.record_kind,p->>'item',(p->>'quantity')::numeric,p->>'uom',p->>'supplier',(p->>'unit_price_ngn')::numeric,(p->>'amount_ngn')::numeric,coalesce(p->>'note',''),batch,receipt is not null)
 on conflict(submitted_by,client_entry_id) do nothing returning id into rid;
 if rid is null then select id into rid from public.farm_records where submitted_by=auth.uid() and client_entry_id=(p->>'client_entry_id')::uuid;
 elsif receipt is not null then insert into farm_private.receipts values(rid,receipt);end if;
 return rid;
end $$;
create table public.farm_transfers (
 id uuid primary key, farm_date date not null, source text not null references public.farm_units, destination text not null references public.farm_units,
 item text not null check(length(trim(item)) between 1 and 160),quantity numeric(16,3) not null check(quantity>0 and quantity<>'NaN'::numeric),
 uom text not null, created_by uuid not null references public.staff,created_at timestamptz not null default now(),check(source<>destination)
);
alter table public.farm_transfers enable row level security;
revoke all on public.farm_transfers from public,anon,authenticated;
grant select on public.farm_transfers to authenticated;
create policy transfer_read on public.farm_transfers for select to authenticated using(farm_private.admin_ok());
create view public.farm_stock with(security_invoker=true) as
 select unit_code,item,uom,sum(qty) as available from (
 select unit_code,lower(trim(item)) as item,uom,case when kind in ('sale','feed_used','mortality') then -quantity else quantity end as qty
 from public.farm_records where not voided and quantity is not null and (kind<>'expense' or uom<>'service')
 union all select source,lower(trim(item)),uom,-quantity from public.farm_transfers
 union all select destination,lower(trim(item)),uom,quantity from public.farm_transfers) s group by unit_code,item,uom;
revoke all on public.farm_stock from public,anon,authenticated;
grant select on public.farm_stock to authenticated;
create function public.move_farm_stock(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid:=(p->>'id')::uuid;available numeric;
begin
 if not farm_private.admin_ok() then raise exception 'Owner access required';end if;
 perform pg_advisory_xact_lock(hashtext(p->>'source'),hashtext(lower(trim(p->>'item'))||':'||(p->>'uom')));
 if exists(select from public.farm_transfers where id=rid and created_by=auth.uid()) then return rid;end if;
 select s.available into available from public.farm_stock s where unit_code=p->>'source' and item=lower(trim(p->>'item')) and uom=p->>'uom';
 if coalesce(available,0)<(p->>'quantity')::numeric then raise exception 'Insufficient stock';end if;
 insert into public.farm_transfers(id,farm_date,source,destination,item,quantity,uom,created_by) values(rid,(p->>'farm_date')::date,p->>'source',p->>'destination',trim(p->>'item'),(p->>'quantity')::numeric,p->>'uom',auth.uid());
 return rid;
end $$;
revoke all on function public.submit_farm_activity(jsonb),public.read_farm_receipt(uuid),public.move_farm_stock(jsonb) from public,anon;
grant execute on function public.submit_farm_activity(jsonb),public.read_farm_receipt(uuid),public.move_farm_stock(jsonb) to authenticated;
commit;
