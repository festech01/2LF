create function public.create_farm_section(p_name text) returns text
language plpgsql security definer set search_path='' as $$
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
  if exists(select from public.farm_units where lower(label) in (lower(code),lower(name))) then
    raise exception 'Section exists' using errcode='23505';
  end if;
  insert into public.farm_units(code,name,is_production) values(label,label,true);
  return label;
end $$;
revoke all on function public.create_farm_section(text) from public, anon;
grant execute on function public.create_farm_section(text) to authenticated;

create table public.farm_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check(length(trim(title)) between 1 and 90),
  message text not null check(length(trim(message)) between 1 and 1500),
  kind text not null check(kind in ('Important','Announcement','Advertisement')),
  audience text not null default 'Staff' check(audience in ('Staff','Public')),
  image text check(length(image)<=190000 and image ~ '^data:image/webp;base64,UklGR[A-Za-z0-9+/]+=*$'),
  published boolean not null default false,
  starts_on date not null,
  ends_on date check(ends_on>=starts_on),
  revision int not null default 1,
  created_at timestamptz not null default now(),
  priority boolean generated always as (kind='Important') stored
);
alter table public.farm_notices enable row level security;
revoke all on public.farm_notices from public, anon, authenticated;
grant select on public.farm_notices to anon, authenticated;
grant insert,update on public.farm_notices to authenticated;
create policy owner_manage on public.farm_notices for all to authenticated
  using ((select farm_private.admin_ok())) with check ((select farm_private.admin_ok()));
create policy public_read on public.farm_notices for select to anon,authenticated
  using (audience='Public' and published and (now() at time zone 'Africa/Lagos')::date
    between starts_on and coalesce(ends_on,'infinity'::date));
create policy team_read on public.farm_notices for select to authenticated
  using (published and (now() at time zone 'Africa/Lagos')::date
    between starts_on and coalesce(ends_on,'infinity'::date)
    and exists(select from public.staff where id=(select auth.uid()) and active));
alter table public.farm_notices add column has_image boolean generated always as (image is not null) stored;
