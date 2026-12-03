begin;

-- A separate one-to-one relation keeps the existing track/version embeds unchanged.
create table public.ab_track_approvals (
  track_id uuid primary key references public.ab_tracks(id) on delete cascade,
  approved_version_id uuid not null,
  foreign key (track_id, approved_version_id)
    references public.ab_versions(track_id, id) on delete cascade
);
alter table public.ab_track_approvals enable row level security;
revoke all on public.ab_track_approvals from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.ab_track_approvals to service_role;

create function public.ab_set_approval(account uuid, track uuid, desired_mix uuid, expected_mix uuid)
returns uuid language plpgsql set search_path = '' as $$
declare saved_mix uuid;
begin
  -- Lock the parent so that the first approval is serialized even when no approval row exists.
  perform 1 from public.ab_tracks where owner_id = account and id = track for update;
  if not found then
    raise exception 'Track unavailable' using errcode = 'P0002';
  end if;
  select approved_version_id into saved_mix from public.ab_track_approvals where track_id = track;
  if saved_mix is not distinct from desired_mix then
    return saved_mix;
  end if;

  if desired_mix is not null and not exists (
    select 1 from public.ab_versions where track_id = track and id = desired_mix
  ) then
    raise exception 'Unavailable mix for this track' using errcode = 'AB003';
  end if;
  if saved_mix is distinct from expected_mix then
    raise exception 'Approval changed' using errcode = 'AB002';
  end if;

  if desired_mix is null then
    delete from public.ab_track_approvals where track_id = track;
  else
    insert into public.ab_track_approvals (track_id, approved_version_id) values (track, desired_mix)
    on conflict (track_id) do update set approved_version_id = excluded.approved_version_id;
  end if;
  return desired_mix;
end $$;
revoke all on function public.ab_set_approval(uuid,uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.ab_set_approval(uuid,uuid,uuid,uuid) to service_role;
commit;
