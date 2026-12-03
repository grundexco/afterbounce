begin;

alter table public.ab_projects
  add column share_token uuid unique,
  add column share_revision integer not null default 0 check (share_revision >= 0);

create function public.ab_set_project_share(account uuid, project uuid, enabled boolean, expected integer)
returns jsonb language plpgsql set search_path = '' as $$
declare token uuid; revision integer;
begin
  select p.share_token, p.share_revision into token, revision from public.ab_projects p
    where p.id = project and p.owner_id = account for no key update;
  if not found then raise exception 'Project unavailable' using errcode = 'P0002'; end if;
  if enabled is null or expected is null or expected < 0 then
    raise exception 'Invalid link setting' using errcode = '22023';
  end if;
  if (expected <> revision and not (expected = revision - 1 and enabled = (token is not null))) then
    raise exception 'Project link changed' using errcode = 'AB006';
  end if;
  if enabled <> (token is not null) then
    token := case when enabled then gen_random_uuid() end;
    revision := revision + 1;
    update public.ab_projects set share_token = token, share_revision = revision where id = project;
  end if;
  return jsonb_build_object('share_token', token, 'share_revision', revision);
end $$;

-- The manifest and each audio grant reflect a single snapshot of membership and current mixes.
create function public.ab_project_manifest(token uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'tracks', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', t.id, 'title', t.title, 'version_id', v.id, 'label', v.label,
      'duration', v.duration, 'peaks', v.peaks
    ) order by s.position)
    from unnest(p.track_ids) with ordinality as s(track_id, position)
    join public.ab_tracks t on t.id = s.track_id and t.owner_id = p.owner_id and t.project_id = p.id
    join public.ab_versions v on v.id = t.current_version_id and v.track_id = t.id and v.owner_id = p.owner_id
  ), '[]'::jsonb))
  from public.ab_projects p where p.share_token = token
$$;

create function public.ab_project_audio_key(token uuid, mix uuid)
returns text language sql stable set search_path = '' as $$
  select v.media_key from public.ab_projects p
  join public.ab_tracks t on t.project_id = p.id and t.owner_id = p.owner_id and t.id = any(p.track_ids)
  join public.ab_versions v on v.track_id = t.id and v.owner_id = p.owner_id and v.id = t.current_version_id
  where p.share_token = token and v.id = mix
$$;

revoke all on function public.ab_set_project_share(uuid,uuid,boolean,integer),
  public.ab_project_manifest(uuid), public.ab_project_audio_key(uuid,uuid) from public, anon, authenticated;
grant execute on function public.ab_set_project_share(uuid,uuid,boolean,integer),
  public.ab_project_manifest(uuid), public.ab_project_audio_key(uuid,uuid) to service_role;

commit;
