begin;
create table public.workspace_brand (
 id integer primary key check(id=1),
 name text not null check(length(trim(name)) between 1 and 80),
 images jsonb not null check(jsonb_typeof(images)='object' and octet_length(images::text)<=1600000),
 revision bigint not null default 1
);
insert into public.workspace_brand values(1,'2LF Integrated Farms','{}',1);
alter table public.workspace_brand enable row level security;
revoke all on public.workspace_brand from public,anon,authenticated;
grant select on public.workspace_brand to anon,authenticated;
grant update(name,images,revision) on public.workspace_brand to authenticated;
create policy brand_public on public.workspace_brand for select using(true);
create policy brand_owner on public.workspace_brand for update to authenticated using(farm_private.admin_ok()) with check(farm_private.admin_ok());
commit;
