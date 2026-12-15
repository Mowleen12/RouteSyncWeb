-- Provision RouteSync mobile login accounts from existing passenger/driver records.
-- Run in Supabase SQL Editor (service_role privileges). Idempotent: safe to re-run.

-- 1. Normalize passenger roles so the app maps them to student/faculty screens.
update public.passengers
set role = case when role ilike '%faculty%' then 'Faculty' else 'Student' end
where role is distinct from case when role ilike '%faculty%' then 'Faculty' else 'Student' end;

-- 2. One app_users login per passenger email (OTP login resolves by email).
insert into public.app_users
  (id, name, email, role, status, campus_scope, phone, external_id, last_active_at)
select
  'p-' || p.id,
  p.name,
  lower(trim(p.email)),
  'passenger',
  'Active',
  'All Campuses',
  coalesce(p.phone, ''),
  'PASS-' || p.id,
  'Just now'
from public.passengers p
where nullif(lower(trim(p.email)), '') is not null
on conflict (email) do update set
  name = excluded.name,
  status = 'Active';

-- 3. One app_users login per driver email.
insert into public.app_users
  (id, name, email, role, status, campus_scope, phone, external_id, last_active_at)
select
  'd-' || d.id,
  d.name,
  lower(trim(d.email)),
  'driver',
  'Active',
  'All Campuses',
  coalesce(d.phone, ''),
  'DRV-' || d.id,
  'Just now'
from public.drivers d
where nullif(lower(trim(d.email)), '') is not null
on conflict (email) do update set
  name = excluded.name,
  role = 'driver',
  status = 'Active';

-- 4. Optional route / vehicle assignment (fill in real ids, then uncomment):
-- update public.passengers set role = 'Faculty', route_id = 'r2', route_name = 'North Campus', pickup_stop = 'Gate 3', vehicle_reg = 'UP16 AT 4821', campus_id = 'gn' where lower(email) = 'kavita.d@sharda.ac.in';
-- update public.drivers set vehicle_id = 'v1', vehicle_reg = 'UP16 AT 4821', route_id = 'r1', route_name = 'Main Transport Bay' where lower(email) = 'driver@example.com';

-- 5. Verify coverage: passenger/driver emails still missing a login.
select coalesce(p.email, d.email) as email,
       case when p.id is not null then 'passenger' else 'driver' end as source
from (select lower(trim(email)) email, id from public.passengers where nullif(email, '') is not null) p
full outer join (select lower(trim(email)) email, id from public.drivers where nullif(email, '') is not null) d
  on p.email = d.email
left join public.app_users u on u.email = coalesce(p.email, d.email)
where u.email is null;
