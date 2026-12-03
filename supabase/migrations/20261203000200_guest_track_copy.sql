begin;

-- A guest source identifies one private copy for this account. Retrying a
-- completed transfer must never overwrite subsequent producer edits.
alter table public.ab_tracks add column guest_source_id uuid;
create unique index ab_guest_track_source on public.ab_tracks(owner_id, guest_source_id)
  where guest_source_id is not null;
alter table public.ab_versions add column guest_history_order integer;

create function public.ab_guest_copy_has_audio(account uuid, object_key text, expected_size bigint, expected_mime text)
returns boolean language plpgsql stable set search_path = '' as $$
declare stored jsonb;
begin
  if split_part(object_key, '/', 1) <> account::text then
    raise exception 'Invalid media reference' using errcode = '22023';
  end if;
  select metadata into stored from storage.objects
    where bucket_id = 'afterbounce-audio' and name = object_key;
  if not found then return false; end if;
  if (stored->>'size')::bigint is distinct from expected_size
    or stored->>'mimetype' is distinct from expected_mime then
    raise exception 'Incomplete audio' using errcode = '22023';
  end if;
  return true;
end $$;

create function public.ab_copy_guest_track(account uuid, snapshot jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  source uuid := (snapshot->>'source_id')::uuid;
  target uuid := (snapshot->>'id')::uuid;
  mix jsonb;
  mix_id uuid;
  stored_track uuid;
  existing record;
  item jsonb;
begin
  -- Competing tabs and retries of a lost final response share this lock.
  perform pg_advisory_xact_lock(hashtextextended(account::text || '/' || source::text, 0));
  select id, current_version_id into existing from public.ab_tracks
    where owner_id = account and guest_source_id = source;
  if found then
    return jsonb_build_object('trackId', existing.id, 'versionId', existing.current_version_id, 'alreadyCopied', true);
  end if;
  if jsonb_typeof(snapshot->'versions') is distinct from 'array' or jsonb_array_length(snapshot->'versions') < 1 then
    raise exception 'Empty history' using errcode = '22023';
  end if;
  insert into public.ab_tracks(id, owner_id, guest_source_id, title, tags, created_at)
    values(target, account, source, snapshot->>'title', snapshot->>'tags', (snapshot->>'created_at')::timestamptz);
  for mix in select value from jsonb_array_elements(snapshot->'versions') loop
    mix_id := (mix->>'id')::uuid;
    stored_track := public.ab_finish_upload(account, mix_id, target, account::text || '/' || mix_id::text || '.' || (mix->>'ext'), mix);
    if stored_track is distinct from target then
      raise exception 'Mix already belongs to a track' using errcode = '22023';
    end if;
    update public.ab_versions set created_at = (mix->>'created_at')::timestamptz,
      guest_history_order = (mix->>'history_order')::int where id = mix_id and owner_id = account;
    for item in select value from jsonb_array_elements(mix->'comments') loop
      insert into public.ab_comments(id, owner_id, version_id, author, body, time, resolved, created_at)
      values((item->>'id')::uuid, account, mix_id, item->>'author', item->>'body', (item->>'time')::float8,
        (item->>'resolved')::boolean, (item->>'created_at')::timestamptz);
    end loop;
    for item in select value from jsonb_array_elements(mix->'visualizers') loop
      insert into public.ab_visualizers(id, owner_id, version_id, name, start, "end", settings, revision, created_at, updated_at)
      values((item->>'id')::uuid, account, mix_id, item->>'name', (item->>'start')::float8, (item->>'end')::float8,
        item->'settings', (item->>'revision')::int, (item->>'created_at')::timestamptz, (item->>'updated_at')::timestamptz);
    end loop;
  end loop;
  if snapshot->>'approved_version_id' is not null then
    perform public.ab_set_approval(account, target, (snapshot->>'approved_version_id')::uuid, null);
  end if;
  return jsonb_build_object('trackId', target, 'versionId', mix_id, 'alreadyCopied', false);
end $$;

revoke all on function public.ab_guest_copy_has_audio(uuid,text,bigint,text), public.ab_copy_guest_track(uuid,jsonb)
  from public, anon, authenticated;
grant execute on function public.ab_guest_copy_has_audio(uuid,text,bigint,text), public.ab_copy_guest_track(uuid,jsonb)
  to service_role;
commit;
