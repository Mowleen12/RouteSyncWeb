-- RouteSync multi-institution + revision support.
-- Additive except for the routesync_records primary key, which must include
-- institution_id so two institutions can reuse the same record IDs.

alter table public.institutions
  add column if not exists sync_revision bigint not null default 0;

alter table public.app_users
  add column if not exists institution_id text;

update public.app_users
set institution_id = 'inst-sharda'
where institution_id is null;

alter table public.app_users
  alter column institution_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'app_users_institution_id_fkey'
  ) then
    alter table public.app_users
      add constraint app_users_institution_id_fkey
      foreign key (institution_id) references public.institutions(id);
  end if;
end $$;

alter table public.app_users
  drop constraint if exists app_users_role_check;

alter table public.app_users
  add constraint app_users_role_check
  check (role in (
    'super_admin',
    'institution_admin',
    'transport_admin',
    'operations_staff',
    'driver',
    'passenger'
  ));

create index if not exists app_users_institution_role_idx
  on public.app_users (institution_id, role);

alter table public.routesync_records
  add column if not exists institution_id text not null default 'inst-sharda';

alter table public.routesync_records
  drop constraint if exists routesync_records_pkey;

alter table public.routesync_records
  add constraint routesync_records_pkey
  primary key (institution_id, record_type, record_id);

create index if not exists routesync_records_institution_updated_idx
  on public.routesync_records (institution_id, record_type, updated_at);

alter table public.vehicles
  add column if not exists institution_id text not null default 'inst-sharda';

create index if not exists vehicles_institution_idx
  on public.vehicles (institution_id);

create or replace function public.bump_sync_revision(p_institution_id text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_revision bigint;
begin
  update public.institutions
  set sync_revision = sync_revision + 1
  where id = p_institution_id
  returning sync_revision into next_revision;

  if next_revision is null then
    raise exception 'Unknown RouteSync institution: %', p_institution_id;
  end if;

  return next_revision;
end;
$$;

revoke all on function public.bump_sync_revision(text) from public, anon, authenticated;
grant execute on function public.bump_sync_revision(text) to service_role;
