begin;
create table public.ab_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  unique(owner_id, id)
);
alter table public.ab_projects enable row level security;
revoke all on public.ab_projects from public, anon, authenticated;
grant select on public.ab_projects to authenticated;
grant all on public.ab_projects to service_role;
create policy owner_read on public.ab_projects for select to authenticated
  using (owner_id = (select auth.uid()));
alter table public.ab_tracks add column project_id uuid,
  add constraint ab_track_project foreign key (owner_id, project_id)
    references public.ab_projects(owner_id, id);
create index ab_project_tracks on public.ab_tracks(project_id) where project_id is not null;

-- Commit a new track and its project together. A replay cannot move an already-filed track.
create function public.ab_finish_project_upload(account uuid, version uuid, project uuid, object_key text, details jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare target uuid; begin
  perform pg_advisory_xact_lock(hashtextextended(version::text,0));
  select track_id into target from public.ab_versions where owner_id=account and id=version and media_key=object_key;
  if found then return target; end if;
  perform 1 from public.ab_projects where id=project and owner_id=account for key share;
  if not found then raise exception 'Project unavailable' using errcode='P0002'; end if;
  target := public.ab_finish_upload(account, version, null, object_key, details);
  update public.ab_tracks set project_id=project where id=target and owner_id=account;
  return target;
end $$;
revoke all on function public.ab_finish_project_upload(uuid,uuid,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.ab_finish_project_upload(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
