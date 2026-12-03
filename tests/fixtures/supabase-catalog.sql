-- Provider-owned objects referenced by the app migrations, for an empty CI database.
create role anon;
create role authenticated;
create role service_role bypassrls;
create role supabase_auth_admin;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role, supabase_auth_admin;
create table auth.users (id uuid primary key);
alter table auth.users owner to supabase_auth_admin;

create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create schema storage;
create table storage.objects (bucket_id text, name text, metadata jsonb);
create table storage.buckets (
  id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
);
grant usage on schema storage to service_role;
grant select on storage.objects to service_role;
