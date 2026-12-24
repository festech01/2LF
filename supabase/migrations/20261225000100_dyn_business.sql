-- Self service owners choose a plan. No automatic charge or expiry.
alter table public.trainee_intake add column plan text not null default 'Normal'
 check(plan in ('Normal','Standard','Multi-Purpose')), add column self_registered boolean not null default false;
create or replace function farm_private.protect_company() returns trigger language plpgsql set search_path='' as $$
begin
 if new.email<>old.email then
  if old.owner_id is not null then raise exception 'Cannot reassign activated workspace';end if;
  new.invited_at:=null;
 end if;
 if new.self_registered then new.expires_at:='infinity'::timestamptz;
 else new.expires_at:=new.activated_at+make_interval(days=>new.access_days); end if;
 return new;
end $$;
create function public.start_business(p_name text,p_plan text) returns void
language plpgsql security definer set search_path='' as $$
declare address text;
begin
 select lower(email) into address from auth.users where id=auth.uid() and email_confirmed_at is not null for update;
 if address is null or length(trim(p_name)) not between 1 and 80 or exists(select from public.staff where id=auth.uid())
 then raise exception 'Verify your email and use a separate business account.';end if;
 insert into public.trainee_intake(email,business_name,access_kind,access_days,invited_at,self_registered,plan)
 values(address,trim(p_name),'Complimentary',1,now(),true,p_plan);
 perform public.open_company();
end $$;
revoke all on function public.start_business(text,text) from public,anon;
grant execute on function public.start_business(text,text) to authenticated;

create table public.team_invites(
 id uuid primary key default gen_random_uuid(),company_id uuid not null default farm_private.current_company(),
 email text not null check(email=lower(trim(email)) and length(email)<=254 and email like '%@%.%'),
 display_name text not null check(length(trim(display_name)) between 1 and 120),
 units text[] not null check(cardinality(units)>0),
 expires_at timestamptz not null default now()+interval '7 days',
 unique(company_id,email)
);
alter table public.team_invites enable row level security;
revoke all on public.team_invites from public,anon,authenticated;
grant select,delete,insert(email,display_name,units) on public.team_invites to authenticated;
create policy own_invites on public.team_invites to authenticated
 using (company_id=farm_private.current_company() and farm_private.admin_ok())
 with check (company_id=farm_private.current_company() and farm_private.admin_ok());
create function public.my_invitations() returns table(id uuid,company text,units text[])
language sql stable security definer set search_path='' as $$
 select i.id,b.name,i.units from public.team_invites i join public.workspace_brand b on b.company_id=i.company_id
 join auth.users u on lower(u.email)=i.email where u.id=auth.uid() and u.email_confirmed_at is not null and i.expires_at>now()
$$;
create function public.join_team(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare invitation public.team_invites;
begin
 select i.* into strict invitation from public.team_invites i join public.my_invitations() m on m.id=i.id where i.id=p_id for update of i;
 insert into public.staff(id,display_name,role,active,company_id) values(auth.uid(),invitation.display_name,'unit_worker',true,invitation.company_id);
 insert into public.staff_units(staff_id,unit_code,company_id) select auth.uid(),unnest(invitation.units),invitation.company_id;
 delete from public.team_invites where id=p_id;
end $$;
revoke all on function public.my_invitations(),public.join_team(uuid) from public,anon;
grant execute on function public.my_invitations(),public.join_team(uuid) to authenticated;

create table public.daily_tasks(
 id uuid primary key default gen_random_uuid(),company_id uuid not null default farm_private.current_company(),
 unit_code text not null,title text not null check(length(trim(title)) between 1 and 250),
 due_on date not null,done boolean not null default false,
 foreign key(company_id,unit_code) references public.farm_units(company_id,code)
);
alter table public.daily_tasks enable row level security;
revoke all on public.daily_tasks from public,anon,authenticated;
grant select,insert(title,due_on,unit_code),update(done) on public.daily_tasks to authenticated;
create policy task_visibility on public.daily_tasks for select to authenticated using
 (company_id=farm_private.current_company() and farm_private.can_log(unit_code));
create policy task_completion on public.daily_tasks for update to authenticated using
 (company_id=farm_private.current_company() and farm_private.can_log(unit_code));
create policy task_creation on public.daily_tasks for insert to authenticated with check
 (company_id=farm_private.current_company() and farm_private.admin_ok());

create table public.support_requests(
 id uuid primary key default gen_random_uuid(), requester uuid not null default auth.uid() references public.staff(id),
 topic text not null check(length(trim(topic)) between 1 and 100),
 message text not null check(length(trim(message)) between 1 and 2000),
 reply text check(length(trim(reply)) between 1 and 2000), created_at timestamptz not null default now()
);
alter table public.support_requests enable row level security;
revoke all on public.support_requests from public,anon,authenticated;
grant select,insert(topic,message),update(reply) on public.support_requests to authenticated;
create policy own_support on public.support_requests for select to authenticated using
 (public.is_platform_owner() or (requester=auth.uid() and farm_private.current_company() is not null));
create policy open_support on public.support_requests for insert to authenticated with check
 (requester=auth.uid() and farm_private.current_company() is not null);
create policy reply_support on public.support_requests for update to authenticated using(public.is_platform_owner());
