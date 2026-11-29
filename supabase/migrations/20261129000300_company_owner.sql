begin;
create table farm_private.company_owner (
 singleton boolean primary key default true check(singleton),
 user_id uuid unique not null references public.staff(id)
);
revoke all on farm_private.company_owner from public,anon,authenticated;
create or replace function farm_private.admin_ok() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from farm_private.company_owner o join public.staff s on s.id=o.user_id
 where s.id=auth.uid() and s.role='super_admin' and s.active)
$$;
create or replace function farm_private.can_log(unit text) returns boolean
language sql stable security definer set search_path='' as $$
 select farm_private.admin_ok() or exists(select from public.staff s join public.staff_units u on s.id=u.staff_id
 where s.id=auth.uid() and s.active and s.role='unit_worker' and u.unit_code=unit)
$$;
create function public.is_company_owner() returns boolean language sql stable security invoker set search_path='' as $$
 select farm_private.admin_ok()
$$;
revoke all on function public.is_company_owner() from public, anon;
grant execute on function public.is_company_owner() to authenticated;
alter table public.farm_records add column supplier text check(length(supplier)<=180),
add column unit_price_ngn numeric(16,2) check(unit_price_ngn>0 and unit_price_ngn<>'NaN'::numeric),
add check(unit_price_ngn is null or (quantity is not null and amount_ngn is not null and amount_ngn=round(quantity*unit_price_ngn,2)));
grant insert(supplier,unit_price_ngn),update(supplier,unit_price_ngn) on public.farm_records to authenticated;
create function public.configure_worker(p_id uuid,p_name text,p_units text[],p_active boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not farm_private.admin_ok() then raise exception 'Owner access required'; end if;
 if p_id=auth.uid() or exists(select from public.staff where id=p_id and role<>'unit_worker') then raise exception 'Worker account required'; end if;
 if coalesce(cardinality(p_units),0)=0 then raise exception 'Assign a farm unit'; end if;
 insert into public.staff(id,display_name,role,active) values(p_id,p_name,'unit_worker',p_active)
 on conflict(id) do update set display_name=excluded.display_name,active=excluded.active;
 delete from public.staff_units where staff_id=p_id;
 insert into public.staff_units select p_id,unnest(p_units);
end;
$$;
revoke all on function public.configure_worker(uuid,text,text[],boolean) from public,anon;
grant execute on function public.configure_worker(uuid,text,text[],boolean) to authenticated;
commit;
