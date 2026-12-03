begin;

-- A revision can address one note. Keeping this optional link in its own table
-- leaves the existing versions-to-comments relationship unambiguous for older clients.
create table public.ab_revision_feedback (
  version_id uuid primary key references public.ab_versions(id) on delete cascade,
  comment_id uuid not null references public.ab_comments(id) on delete cascade
);
create index ab_revision_feedback_comment on public.ab_revision_feedback(comment_id);
alter table public.ab_revision_feedback enable row level security;
revoke all on public.ab_revision_feedback from public, anon, authenticated, service_role;
grant select, insert on public.ab_revision_feedback to service_role;

create or replace function public.ab_finish_upload(account uuid, version uuid, track uuid, object_key text, details jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare
  target uuid;
  stored jsonb;
  version_count integer;
  note_reference text := nullif(details->>'addressed_comment_id', '');
  source_note uuid;
begin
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
  if note_reference is not null then
    if track is null or note_reference !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
      raise exception 'Invalid feedback reference' using errcode='AB001';
    end if;
    source_note := note_reference::uuid;
  end if;
  if track is null then
    insert into public.ab_tracks(owner_id,title,tags) values(account, details->>'title', coalesce(details->>'tags','')) returning id into target;
  else
    select id into target from public.ab_tracks where id=track and owner_id=account for update;
    if not found then raise exception 'Track unavailable' using errcode='P0002'; end if;
  end if;

  if source_note is not null then
    perform 1 from public.ab_comments c
      join public.ab_versions v on v.id=c.version_id and v.owner_id=c.owner_id
      where c.id=source_note and v.track_id=target and v.owner_id=account
      for key share of c;
    if not found then raise exception 'Invalid feedback reference' using errcode='AB001'; end if;
  end if;
  select count(*) into version_count from public.ab_versions where track_id=target;
  insert into public.ab_versions(id,owner_id,track_id,label,filename,media_key,mime,size,duration,bpm,musical_key,peaks,change_note)
    values(version,account,target,coalesce(nullif(details->>'label',''),'Mix ' || (version_count+1)),details->>'filename',object_key,
      details->>'mime',(stored->>'size')::bigint,(details->>'duration')::double precision,(details->>'bpm')::numeric,coalesce(details->>'musical_key',''),details->'peaks',
      coalesce(btrim(details->>'change_note'),''));
  if source_note is not null then
    insert into public.ab_revision_feedback(version_id,comment_id) values(version,source_note);
  end if;
  update public.ab_tracks set current_version_id=version where id=target;
  return target;
end $$;

commit;
