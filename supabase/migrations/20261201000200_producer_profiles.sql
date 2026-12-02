begin;

create table public.ab_profiles (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  artist_name text not null check (length(trim(artist_name)) between 1 and 80),
  handle text unique check (handle ~ '^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$'),
  role text not null default '' check (length(role) <= 60),
  location text not null default '' check (length(location) <= 80),
  bio text not null default '' check (length(bio) <= 360),
  website text not null default '' check (website = '' or (length(website) <= 500 and website ~ '^https://[^[:space:]]+$')),
  sleeve text not null default 'fern' check (sleeve in ('fern','clay','ink','ochre')),
  featured_token uuid,
  published boolean not null default false check (not published or handle is not null),
  revision integer not null default 1 check (revision > 0)
);
alter table public.ab_profiles enable row level security;
revoke all on public.ab_profiles from public, anon, authenticated;
grant select, insert, update on public.ab_profiles to authenticated;
grant all on public.ab_profiles to service_role;
create policy own_profile_read on public.ab_profiles for select to authenticated using (owner_id = (select auth.uid()));
create policy own_profile_insert on public.ab_profiles for insert to authenticated with check (owner_id = (select auth.uid()));
create policy own_profile_update on public.ab_profiles for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- One opt-in page, projected without account or library fields. Revoking a share
-- immediately removes that feature, even if the producer creates a new share later.
create function public.ab_public_profile(profile_handle text)
returns table (artist_name text, handle text, role text, location text, bio text, website text, sleeve text, featured_title text, featured_token uuid)
language sql stable security definer set search_path = '' as $$
  select p.artist_name, p.handle, p.role, p.location, p.bio, p.website, p.sleeve, t.title, t.share_token
  from public.ab_profiles p
  left join public.ab_tracks t on t.owner_id = p.owner_id and t.share_token = p.featured_token
  where p.published and p.handle = lower(profile_handle);
$$;
revoke all on function public.ab_public_profile(text) from public;
grant execute on function public.ab_public_profile(text) to anon, authenticated, service_role;

commit;
