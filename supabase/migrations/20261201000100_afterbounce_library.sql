begin;

create table public.ab_tracks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  tags text not null default '' check (length(tags) <= 300),
  current_version_id uuid,
  share_token uuid unique,
  downloads boolean not null default false,
  created_at timestamptz not null default now(),
  unique (owner_id,id)
);
create table public.ab_versions (
  id uuid primary key,
  owner_id uuid not null,
  track_id uuid not null,
  label text not null check (length(label) between 1 and 100),
  filename text not null check (length(filename) between 1 and 250),
  media_key text not null unique,
  mime text not null,
  size bigint not null check (size between 1 and 52428800),
  duration double precision not null check (duration > 0 and duration <= 600),
  bpm numeric check (bpm between 20 and 300),
  musical_key text not null default '' check (length(musical_key) <= 16),
  peaks jsonb not null check (jsonb_typeof(peaks) = 'array' and jsonb_array_length(peaks) = 160),
  created_at timestamptz not null default now(),
  foreign key (owner_id,track_id) references public.ab_tracks(owner_id,id) on delete cascade,
  unique (owner_id,id), unique (track_id,id)
);
alter table public.ab_tracks add constraint ab_current_mix
  foreign key (id,current_version_id) references public.ab_versions(track_id,id) deferrable initially deferred;
create table public.ab_comments (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null, version_id uuid not null,
  author text not null check (length(trim(author)) between 1 and 60),
  body text not null check (length(trim(body)) between 1 and 2000),
  time double precision not null check (time >= 0), resolved boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (owner_id,version_id) references public.ab_versions(owner_id,id) on delete cascade
);
create table public.ab_visualizers (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null, version_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 80),
  start double precision not null check (start >= 0), "end" double precision not null check ("end" > start),
  settings jsonb not null, revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (owner_id,version_id) references public.ab_versions(owner_id,id) on delete cascade
);
create index ab_versions_history on public.ab_versions (track_id,created_at desc);
create index ab_comments_time on public.ab_comments (version_id,time);
create index ab_visualizers_saved on public.ab_visualizers (version_id,updated_at desc);

-- Browsers may read their own rows. The Next server validates every mutation and
-- resolves guest tokens before selecting the guest's permitted fields.
do $$ declare t text; begin
  foreach t in array array['ab_tracks','ab_versions','ab_comments','ab_visualizers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy owner_read on public.%I for select to authenticated using (owner_id = (select auth.uid()))',t);
  end loop;
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('afterbounce-audio','afterbounce-audio',false,52428800,array['audio/mpeg','audio/wav','audio/mp4','audio/flac','audio/ogg']);

-- The upload path is minted by the server. Never accept an object from another
-- account. Retry completion against the same version ID without creating a mix.
create function public.ab_finish_upload(account uuid, version uuid, track uuid, object_key text, details jsonb)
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
  insert into public.ab_versions(id,owner_id,track_id,label,filename,media_key,mime,size,duration,bpm,musical_key,peaks)
    values(version,account,target,coalesce(nullif(details->>'label',''),'Mix ' || (version_count+1)),details->>'filename',object_key,
      details->>'mime',(stored->>'size')::bigint,(details->>'duration')::double precision,(details->>'bpm')::numeric,coalesce(details->>'musical_key',''),details->'peaks');
  update public.ab_tracks set current_version_id=version where id=target;
  return target;
end $$;

create function public.ab_share(account uuid, track uuid, enabled boolean) returns void
language plpgsql set search_path = '' as $$ begin
  update public.ab_tracks set share_token = case when enabled then coalesce(share_token,gen_random_uuid()) end where id=track and owner_id=account;
  if not found then raise exception 'Track unavailable' using errcode='P0002'; end if;
end $$;

create function public.ab_guest_note(token uuid, mix uuid, guest text, note text, at_seconds double precision) returns uuid
language plpgsql set search_path = '' as $$
declare source public.ab_versions; result uuid; begin
  select v.* into source from public.ab_versions v join public.ab_tracks t on t.id=v.track_id
    where v.id=mix and t.share_token=token for update of t;
  if not found then raise exception 'Listening link unavailable' using errcode='P0002'; end if;
  if at_seconds < 0 or at_seconds > source.duration then raise exception 'Time outside mix' using errcode='22023'; end if;
  if (select count(*) from public.ab_comments where version_id=mix and created_at > now()-interval '1 minute') >= 30 then
    raise exception 'Too many recent notes' using errcode='P0429';
  end if;
  insert into public.ab_comments(owner_id,version_id,author,body,time) values(source.owner_id,mix,guest,note,at_seconds) returning id into result;
  return result;
end $$;

revoke all on function public.ab_finish_upload(uuid,uuid,uuid,text,jsonb),public.ab_share(uuid,uuid,boolean),public.ab_guest_note(uuid,uuid,text,text,double precision) from public, anon, authenticated;
grant execute on function public.ab_finish_upload(uuid,uuid,uuid,text,jsonb),public.ab_share(uuid,uuid,boolean),public.ab_guest_note(uuid,uuid,text,text,double precision) to service_role;
commit;
