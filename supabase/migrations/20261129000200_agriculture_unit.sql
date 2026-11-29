insert into public.farm_units (code, name, is_production)
values ('Agriculture', 'Agriculture', true)
on conflict (code) do nothing;
