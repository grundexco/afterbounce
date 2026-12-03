begin;

alter table public.ab_projects
  add column track_ids uuid[] not null default '{}';

-- Keep the playlist and membership in one transaction, including uploads from older clients.
create function public.ab_sync_project_order() returns trigger
language plpgsql set search_path = '' as $$
declare previous_project uuid; next_project uuid; item uuid;
begin
  if tg_op <> 'INSERT' then previous_project := old.project_id; item := old.id; end if;
  if tg_op <> 'DELETE' then next_project := new.project_id; item := new.id; end if;
  if previous_project is not distinct from next_project then return null; end if;

  -- Opposite moves between two projects must take the same locks in the same order.
  -- NO KEY UPDATE remains compatible with the project-upload foreign key check.
  perform id from public.ab_projects where id in (previous_project, next_project)
    order by id for no key update;
  if previous_project is not null then
    update public.ab_projects set track_ids = array_remove(track_ids, item) where id = previous_project;
  end if;
  if next_project is not null then
    update public.ab_projects set track_ids = array_append(track_ids, item) where id = next_project;
  end if;
  return null;
end $$;
revoke all on function public.ab_sync_project_order() from public, anon, authenticated;
grant execute on function public.ab_sync_project_order() to service_role;

create trigger ab_track_project_order
after insert or update of project_id or delete on public.ab_tracks
for each row execute function public.ab_sync_project_order();

-- Retain the initial library presentation. Future additions append and revisions stay in place.
update public.ab_projects p set track_ids = m.ids from (
  select project_id, array_agg(id order by created_at desc, id) ids
  from public.ab_tracks where project_id is not null group by project_id
) m where p.id = m.project_id;

create function public.ab_reorder_project(account uuid, project uuid, expected uuid[], desired uuid[])
returns uuid[] language plpgsql set search_path = '' as $$
declare current_ids uuid[];
begin
  select track_ids into current_ids from public.ab_projects where owner_id = account and id = project
    for no key update;
  if not found then raise exception 'Project unavailable' using errcode = 'P0002'; end if;

  -- Both lists must describe the same set exactly once. Validate before accepting an idempotent retry.
  if desired is null or expected is null
    or coalesce(array_ndims(desired), 1) <> 1 or coalesce(array_ndims(expected), 1) <> 1
    or cardinality(expected) <> cardinality(desired)
    or cardinality(desired) <> (select count(distinct id) from unnest(desired) id)
    or not expected @> desired
  then raise exception 'Invalid project order' using errcode = 'AB005'; end if;

  if current_ids = desired then return desired; end if;
  if current_ids <> expected then raise exception 'Project order changed' using errcode = 'AB004'; end if;
  update public.ab_projects set track_ids = desired where id = project and owner_id = account;
  return desired;
end $$;
revoke all on function public.ab_reorder_project(uuid,uuid,uuid[],uuid[]) from public, anon, authenticated;
grant execute on function public.ab_reorder_project(uuid,uuid,uuid[],uuid[]) to service_role;

commit;
