import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedPublicClient: SupabaseClient | null = null;

export function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceRoleKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();
  const anonKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  let urlHost: string | null = null;
  if (url) {
    try {
      urlHost = new URL(url).host;
    } catch {
      urlHost = null;
    }
  }

  return {
    url,
    serviceRoleKey,
    anonKey,
    urlHost,
    configured: Boolean(url && serviceRoleKey && urlHost),
  };
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg.configured) return null;
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(cfg.url, cfg.serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedAdminClient;
}

export function getSupabaseAnon(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.anonKey || !cfg.urlHost) return null;
  if (!cachedPublicClient) {
    cachedPublicClient = createClient(cfg.url, cfg.anonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedPublicClient;
}

export const SUPABASE_SCHEMA_SQL = `-- RouteSync — Urban Motion: Supabase PostgreSQL Schema
-- Run this script in your Supabase Project -> SQL Editor to sync mobile app & admin console tables.

create extension if not exists "pgcrypto";

create table if not exists public.institutions (
  id text primary key,
  name text not null,
  type text not null default 'University',
  sync_revision bigint not null default 0,
  email text not null,
  phone text not null,
  address text not null,
  campus_count integer not null default 3,
  morning_window text not null default '06:30 AM – 09:30 AM',
  evening_window text not null default '03:30 PM – 06:45 PM',
  attendance_cutoff text not null default '30 minutes before trip start',
  gps_polling_interval text not null default 'Every 5 seconds',
  setup_completed boolean not null default true,
  plan_name text not null default 'Enterprise Campus',
  vehicle_limit integer not null default 75,
  passenger_limit integer not null default 5000,
  renewal_date text not null default '01 Apr 2027',
  updated_at timestamptz not null default now()
);

grant usage on schema public to service_role;
grant select, insert, update on table public.institutions to service_role;

create table if not exists public.app_users (
  id text primary key,
  supabase_auth_id uuid,
  name text not null,
  email text not null unique,
  role text not null check (role in ('super_admin','institution_admin','transport_admin','operations_staff','driver','passenger')),
  institution_id text not null default 'inst-sharda' references public.institutions(id),
  status text not null default 'Active' check (status in ('Active','Invited','Suspended')),
  campus_scope text not null default 'All Campuses',
  phone text not null default '',
  external_id text not null default '',
  last_active_at text not null default 'Just now',
  created_at timestamptz not null default now()
);

create index if not exists app_users_institution_role_idx
  on public.app_users (institution_id, role);

create table if not exists public.vehicles (
  id text primary key,
  registration text not null unique,
  model text not null,
  type text not null,
  capacity integer not null default 42,
  fuel_type text not null default 'CNG',
  gps_device_id text not null,
  driver_id text,
  driver_name text not null default 'Unassigned',
  route_id text,
  route_name text not null default 'Main Transport Bay',
  institution_id text not null default 'inst-sharda',
  campus_id text not null default 'gn',
  campus_name text not null default 'Greater Noida Main',
  availability text not null default 'Available',
  status text not null default 'Idle',
  insurance_expiry text not null default '2027-08-15',
  fitness_expiry text not null default '2027-03-20',
  puc_expiry text not null default '2027-01-11',
  next_service_due text not null default '08 Dec 2026',
  current_location text not null default 'Depot',
  onboard_count integer not null default 0,
  map_x integer not null default 380,
  map_y integer not null default 262,
  updated_at timestamptz not null default now()
);

create index if not exists vehicles_institution_idx
  on public.vehicles (institution_id);

create table if not exists public.drivers (
  id text primary key,
  name text not null,
  employee_id text not null unique,
  phone text not null,
  email text not null,
  vehicle_id text,
  vehicle_reg text not null default 'Unassigned',
  route_id text,
  route_name text not null default 'Unassigned',
  availability text not null default 'Available',
  status text not null default 'Standby',
  licence_number text not null,
  badge_class text not null default 'HMV Commercial',
  licence_expiry text not null default '14 Nov 2028',
  emergency_contact text not null default '',
  campus_name text not null default 'Greater Noida Main',
  address text not null default '',
  incidents_30d integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.routes (
  id text primary key,
  code text not null unique,
  name text not null,
  campus_id text not null default 'gn',
  vehicle_reg text not null default 'Unassigned',
  driver_name text not null default 'Unassigned',
  passenger_count integer not null default 0,
  stop_count integer not null default 0,
  distance_km numeric not null default 20,
  duration_min integer not null default 40,
  status text not null default 'Active',
  capacity_usage_pct integer not null default 80,
  on_time_pct integer not null default 95
);

create table if not exists public.stops (
  id text primary key,
  route_id text references public.routes(id) on delete cascade,
  name text not null,
  coordinates text not null,
  designation text not null default 'Pickup',
  est_arrival text not null default '08:00 AM',
  passenger_count integer not null default 0,
  order_index integer not null default 1,
  map_x integer not null default 220,
  map_y integer not null default 280
);

create table if not exists public.passengers (
  id text primary key,
  name text not null,
  institution_id text not null unique,
  role text not null default 'Student',
  department text not null default '',
  phone text not null default '',
  email text not null default '',
  route_id text not null default 'r1',
  route_name text not null default '',
  pickup_stop text not null default '',
  vehicle_reg text not null default '',
  campus_id text not null default 'gn',
  status text not null default 'Active',
  self_reported_status text not null default 'Present',
  self_reported_time text not null default '07:20 AM',
  driver_verified_status text not null default 'Boarded',
  driver_verified_time text not null default '08:02 AM'
);

create table if not exists public.schedules (
  id text primary key,
  route_id text not null,
  route_name text not null,
  shift text not null default 'Morning Pickup',
  departure_time text not null,
  est_arrival text not null,
  vehicle_reg text not null,
  driver_name text not null,
  operating_days text not null default 'Mon – Sat',
  status text not null default 'Active'
);

create table if not exists public.trips (
  id text primary key,
  trip_code text not null unique,
  route_id text not null,
  route_name text not null,
  vehicle_reg text not null,
  driver_name text not null,
  date_label text not null,
  timing_label text not null,
  distance_km numeric not null default 24.8,
  boarded_count integer not null default 0,
  capacity integer not null default 42,
  status text not null default 'On Route',
  progress_pct integer not null default 50
);

create table if not exists public.notifications (
  id text primary key,
  title text not null,
  audience text not null,
  message text not null,
  delivered_text text not null default 'Delivered',
  sent_at timestamptz not null default now()
);

create table if not exists public.complaints (
  id text primary key,
  ticket_code text not null unique,
  priority text not null default 'Medium Priority',
  category text not null default 'General',
  summary text not null,
  meta text not null,
  assigned_staff text not null default 'Vikram Mehta (Transport Admin)',
  resolution_notes text not null default '',
  status text not null default 'Open',
  is_incident boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id text primary key,
  actor text not null,
  action text not null,
  target text not null,
  source text not null default 'Admin Console',
  created_at timestamptz not null default now()
);

-- Server-only persistence for the RouteSync workspace state. RLS stays enabled
-- without anon policies; only the server-side Supabase secret can access it.
create table if not exists public.routesync_records (
  institution_id text not null default 'inst-sharda',
  record_type text not null,
  record_id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (institution_id, record_type, record_id)
);

create index if not exists routesync_records_institution_updated_idx
  on public.routesync_records (institution_id, record_type, updated_at);

alter table public.routesync_records enable row level security;
grant usage on schema public to service_role;
grant select, insert, update, delete on table public.routesync_records to service_role;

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

-- Enable Realtime on operational tables for live dashboard analytics
do $$
declare
  table_name text;
begin
  foreach table_name in array array['vehicles', 'trips', 'passengers', 'complaints', 'app_users', 'routesync_records']
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end
$$;
`;
