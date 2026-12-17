-- The website's server-side store reads and writes institution configuration.
grant usage on schema public to service_role;
grant select, insert, update on table public.institutions to service_role;
