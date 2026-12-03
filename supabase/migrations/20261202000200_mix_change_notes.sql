begin;

alter table public.ab_versions add column change_note text not null default ''
  check (char_length(change_note) <= 500);

-- Keep the source mix and its note in the same transaction. A replay returns
-- the already-saved mix and leaves any later edits to its note intact.
create or replace function public.ab_finish_upload(account uuid, version uuid, track uuid, object_key text, details jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare target uuid; stored jsonb; version_count integer; begin
  if split_part(object_key,'/',1) <> account::text or split_part(object_key,'/',2) !~ ('^' || version::text || '\.(wav|mp3|m4a|flac|ogg)$') or split_part(object_key,'/',3) <> '' then
    raise exception 'Invalid media reference' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(version::text,0));
  select track_id into target from public.ab_versions where owner_id=account and id=version and media_key=object_key;
  if found then return target; end if;
  select metadata into stored from storage.objects where bucket_id='afterbounce-audio' and name=object_key;
  if stored is null or (stored->>'size')::bigint is distinct from (details->>'size')::bigint or stored->>'mimetype' is distinct from details->>'mime' then
    raise exception 'Uploaded file is missing or incomplete' using errcode='22023';
  end if;
  if track is null then
    insert into public.ab_tracks(owner_id,title,tags) values(account, details->>'title', coalesce(details->>'tags','')) returning id into target;
  else
    select id into target from public.ab_tracks where id=track and owner_id=account for update;
    if not found then raise exception 'Track unavailable' using errcode='P0002'; end if;
  end if;
  select count(*) into version_count from public.ab_versions where track_id=target;
  insert into public.ab_versions(id,owner_id,track_id,label,filename,media_key,mime,size,duration,bpm,musical_key,peaks,change_note)
    values(version,account,target,coalesce(nullif(details->>'label',''),'Mix ' || (version_count+1)),details->>'filename',object_key,
      details->>'mime',(stored->>'size')::bigint,(details->>'duration')::double precision,(details->>'bpm')::numeric,coalesce(details->>'musical_key',''),details->'peaks',
      coalesce(btrim(details->>'change_note'),''));
  update public.ab_tracks set current_version_id=version where id=target;
  return target;
end $$;

commit;
