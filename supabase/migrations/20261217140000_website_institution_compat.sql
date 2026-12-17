-- Align the shared institutions table with the website's tenant store.
-- Older Android schemas use institution IDs such as "sharda" and omit
-- the website's contact and operational configuration columns.

alter table public.institutions
  add column if not exists initials text not null default '',
  add column if not exists code text,
  add column if not exists helpline text not null default '',
  add column if not exists city text not null default '',
  add column if not exists state text not null default '',
  add column if not exists country text not null default 'India',
  add column if not exists email text not null default '',
  add column if not exists phone text not null default '',
  add column if not exists address text not null default '',
  add column if not exists campus_count integer not null default 3,
  add column if not exists morning_window text not null default '06:30 AM – 09:30 AM',
  add column if not exists evening_window text not null default '03:30 PM – 06:45 PM',
  add column if not exists attendance_cutoff text not null default '30 minutes before trip start',
  add column if not exists gps_polling_interval text not null default 'Every 5 seconds',
  add column if not exists setup_completed boolean not null default true,
  add column if not exists plan_name text not null default 'Enterprise Campus',
  add column if not exists vehicle_limit integer not null default 75,
  add column if not exists passenger_limit integer not null default 5000,
  add column if not exists renewal_date text not null default '01 Apr 2027',
  add column if not exists sync_revision bigint not null default 0,
  add column if not exists updated_at timestamptz not null default now();

alter table public.institutions
  alter column initials set default '',
  alter column code set default ('RS-' || replace(gen_random_uuid()::text, '-', '')),
  alter column helpline set default '';

do $$
declare
  legacy_sharda public.institutions%rowtype;
begin
  if not exists (
    select 1 from public.institutions where id = 'inst-sharda'
  ) then
    select * into legacy_sharda
    from public.institutions
    where id = 'sharda';

    if found then
      insert into public.institutions (
        id, initials, name, type, code, helpline, city, state, country,
        email, phone, address, campus_count, morning_window, evening_window,
        attendance_cutoff, gps_polling_interval, setup_completed, plan_name,
        vehicle_limit, passenger_limit, renewal_date, sync_revision, updated_at
      ) values (
        'inst-sharda',
        coalesce(nullif(legacy_sharda.initials, ''), 'SU'),
        legacy_sharda.name,
        legacy_sharda.type,
        'ROUTESYNC-INST-SHARDA',
        legacy_sharda.helpline,
        coalesce(nullif(legacy_sharda.city, ''), 'Greater Noida'),
        coalesce(nullif(legacy_sharda.state, ''), 'Uttar Pradesh'),
        coalesce(nullif(legacy_sharda.country, ''), 'India'),
        legacy_sharda.email,
        coalesce(nullif(legacy_sharda.phone, ''), legacy_sharda.helpline),
        coalesce(nullif(legacy_sharda.address, ''), 'Sharda University, Greater Noida, Uttar Pradesh'),
        legacy_sharda.campus_count,
        legacy_sharda.morning_window,
        legacy_sharda.evening_window,
        legacy_sharda.attendance_cutoff,
        legacy_sharda.gps_polling_interval,
        legacy_sharda.setup_completed,
        legacy_sharda.plan_name,
        legacy_sharda.vehicle_limit,
        legacy_sharda.passenger_limit,
        legacy_sharda.renewal_date,
        legacy_sharda.sync_revision,
        now()
      )
      on conflict do nothing;
    else
      insert into public.institutions (
        id, initials, name, type, code, helpline, city, state, country,
        email, phone, address
      ) values (
        'inst-sharda', 'SU', 'Sharda University', 'University',
        'ROUTESYNC-INST-SHARDA', '', 'Greater Noida', 'Uttar Pradesh', 'India',
        '', '', 'Sharda University, Greater Noida, Uttar Pradesh'
      )
      on conflict do nothing;
    end if;
  end if;
end;
$$;
