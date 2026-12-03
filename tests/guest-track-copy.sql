-- Disposable fixture. A complete multi-mix copy either appears in full or is invisible.
begin;
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000001');
insert into storage.objects(bucket_id,name,metadata) values
 ('afterbounce-audio','10000000-0000-4000-8000-000000000001/20000000-0000-8000-8000-000000000001.wav','{"size":4096,"mimetype":"audio/wav"}'),
 ('afterbounce-audio','10000000-0000-4000-8000-000000000001/30000000-0000-8000-8000-000000000001.wav','{"size":4096,"mimetype":"audio/wav"}');
set local role service_role;
do $$
declare
  owner uuid := '10000000-0000-4000-8000-000000000001';
  first_mix uuid := '20000000-0000-8000-8000-000000000001';
  latest uuid := '30000000-0000-8000-8000-000000000001';
  target uuid := gen_random_uuid();
  note uuid := gen_random_uuid();
  recipe uuid := gen_random_uuid();
  source uuid := gen_random_uuid();
  original jsonb;
  revision jsonb;
  snapshot jsonb;
  saved jsonb;
  object_key text := owner::text || '/' || latest::text || '.wav';
begin
  if not public.ab_guest_copy_has_audio(owner, object_key, 4096, 'audio/wav') then raise exception 'Staged object missing'; end if;
  if public.ab_guest_copy_has_audio(owner, object_key || '.missing', 4096, 'audio/wav') then raise exception 'Absent audio considered ready'; end if;
  begin
    perform public.ab_guest_copy_has_audio(gen_random_uuid(), object_key, 4096, 'audio/wav');
    raise exception 'Foreign object accepted';
  exception when sqlstate '22023' then null; end;
  begin
    perform public.ab_guest_copy_has_audio(owner, object_key, 1, 'audio/wav');
    raise exception 'Partial upload accepted';
  exception when sqlstate '22023' then null; end;

  original := jsonb_build_object('id',first_mix,'filename','test.wav','ext','wav','size',4096,'mime','audio/wav','duration',3,
    'peaks',to_jsonb(array_fill(0,array[160])),'label','First mix','created_at','2026-12-01T00:00:00Z','history_order',0,
    'comments',jsonb_build_array(jsonb_build_object('id',note,'author','Reviewer','body','Version one note','time',2,'resolved',true,'created_at',now())),
    'visualizers',jsonb_build_array(jsonb_build_object('id',recipe,'start',0,'end',2,'name','Hook','settings','{"style":"orbit"}'::jsonb,
      'revision',3,'created_at',now(),'updated_at',now())));
  revision := original || jsonb_build_object('id',latest,'size',12,'history_order',1,'addressed_comment_id',note,
    'comments','[]'::jsonb,'visualizers','[]'::jsonb,'label','Revision','change_note','Adjusted the bass');
  snapshot := jsonb_build_object('id',target,'source_id',source,'title','Transfer','tags','test','created_at',now(),
    'approved_version_id',first_mix,'versions',jsonb_build_array(original,revision));
  begin
    perform public.ab_copy_guest_track(owner,snapshot);
    raise exception 'Copy committed with incomplete second mix';
  exception when sqlstate '22023' then null; end;
  if exists(select 1 from public.ab_tracks where id=target)
    or exists(select 1 from public.ab_comments where id=note) then raise exception 'Partial history surfaced'; end if;

  snapshot := jsonb_set(snapshot,'{versions,1,size}','4096');
  saved := public.ab_copy_guest_track(owner,snapshot);
  if saved is distinct from jsonb_build_object('trackId',target,'versionId',latest,'alreadyCopied',false) then raise exception 'Wrong destination'; end if;
  if not exists(select 1 from public.ab_tracks where owner_id=owner and id=target and guest_source_id=source and current_version_id=latest
      and share_token is null and downloads=false and project_id is null)
    or not exists(select 1 from public.ab_versions where id=latest and track_id=target and change_note='Adjusted the bass' and guest_history_order=1)
    or not exists(select 1 from public.ab_versions where id=first_mix and track_id=target and guest_history_order=0)
    or not exists(select 1 from public.ab_revision_feedback where version_id=latest and comment_id=note)
    or not exists(select 1 from public.ab_visualizers v where v.id=recipe and v.version_id=first_mix and v.revision=3)
    or not exists(select 1 from public.ab_comments where id=note and version_id=first_mix and resolved and time=2)
    or not exists(select 1 from public.ab_track_approvals where track_id=target and approved_version_id=first_mix)
  then raise exception 'Lost private mix history'; end if;

  update public.ab_tracks set title='New account title' where id=target;
  saved := public.ab_copy_guest_track(owner,snapshot);
  if saved is distinct from jsonb_build_object('trackId',target,'versionId',latest,'alreadyCopied',true)
    or (select title from public.ab_tracks where id=target) <> 'New account title'
    or (select count(*) from public.ab_versions where track_id=target) <> 2 then raise exception 'Repeat changed the destination'; end if;
end $$;

do $$ begin
  if has_function_privilege('anon','public.ab_copy_guest_track(uuid,jsonb)','execute')
    or has_function_privilege('authenticated','public.ab_copy_guest_track(uuid,jsonb)','execute')
    or has_function_privilege('anon','public.ab_guest_copy_has_audio(uuid,text,bigint,text)','execute')
    or has_function_privilege('authenticated','public.ab_guest_copy_has_audio(uuid,text,bigint,text)','execute')
  then raise exception 'Client can invoke server-only copy operations'; end if;
end $$;
rollback;
