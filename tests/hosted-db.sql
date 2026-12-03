-- Run only against a disposable Supabase development database after migration.
-- All generated account, track, and storage metadata fixtures roll back.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into storage.objects(bucket_id,name,metadata) values
('afterbounce-audio','00000000-0000-4000-8000-000000000001/10000000-0000-4000-8000-000000000001.wav','{"size":4096,"mimetype":"audio/wav"}'),
('afterbounce-audio','00000000-0000-4000-8000-000000000002/20000000-0000-4000-8000-000000000001.wav','{"size":4096,"mimetype":"audio/wav"}'),
('afterbounce-audio','00000000-0000-4000-8000-000000000001/10000000-0000-4000-8000-000000000004.wav','{"size":4096,"mimetype":"audio/wav"}'),
('afterbounce-audio','00000000-0000-4000-8000-000000000001/10000000-0000-4000-8000-000000000003.wav','{"size":4096,"mimetype":"audio/wav"}'),
('afterbounce-audio','00000000-0000-4000-8000-000000000001/10000000-0000-4000-8000-000000000002.wav','{"size":4096,"mimetype":"audio/wav"}');
set local role service_role;
do $$
declare alice uuid := '00000000-0000-4000-8000-000000000001'; bob uuid := '00000000-0000-4000-8000-000000000002';
  original uuid := '10000000-0000-4000-8000-000000000001'; revision uuid := '10000000-0000-4000-8000-000000000002'; other uuid := '20000000-0000-4000-8000-000000000001';
  sibling_mix uuid := '10000000-0000-4000-8000-000000000003';
  source_note uuid; sibling_note uuid; foreign_note uuid; bad_ref text;
  track uuid; bob_track uuid; token uuid; details jsonb := jsonb_build_object('size',4096,'duration',2.000625,'filename','hook.wav','mime','audio/wav','title','Test mix','peaks',to_jsonb(array_fill(0,array[160])));
begin
  track := public.ab_finish_upload(alice,original,null,alice||'/'||original||'.wav',details);
  if public.ab_finish_upload(alice,original,null,alice||'/'||original||'.wav',details) <> track or (select count(*) from public.ab_versions where track_id=track) <> 1 then raise exception 'Retry duplicated mix'; end if;
  bob_track := public.ab_finish_upload(bob,other,null,bob||'/'||other||'.wav',details);
  begin perform public.ab_finish_upload(alice,revision,bob_track,alice||'/'||revision||'.wav',details); raise exception 'Cross-owner revision accepted'; exception when no_data_found then null; end;
  perform public.ab_share(alice,track,true);
  select share_token into token from public.ab_tracks where id=track;
  source_note := public.ab_guest_note(token,original,'Test listener','Original note',1.0);
  if (select allow_comments from public.ab_tracks where id=track) is distinct from true then raise exception 'Existing reviewer behavior changed'; end if;
  update public.ab_tracks set allow_comments=false where id=track;
  begin
    perform public.ab_guest_note(token,original,'Test listener','Disabled note',1.0);
    raise exception 'Listen-only note was accepted';
  exception when sqlstate 'AB007' then null; end;
  if (select count(*) from public.ab_comments where version_id=original) <> 1 then raise exception 'Denied listener note was stored'; end if;
  update public.ab_tracks set allow_comments=true where id=track;
  if exists(select 1 from public.ab_track_approvals where track_id = track) then raise exception 'Unexpected default approval'; end if;
  if public.ab_set_approval(alice,track,original,null) is distinct from original then raise exception 'Approval was not committed'; end if;
  perform public.ab_finish_upload(alice,sibling_mix,null,alice||'/'||sibling_mix||'.wav',details);
  insert into public.ab_comments(owner_id,version_id,author,body,time) values
    (alice,sibling_mix,'Producer','Other track',1.0) returning id into sibling_note;
  insert into public.ab_comments(owner_id,version_id,author,body,time) values
    (bob,other,'Producer','Other owner',1.0) returning id into foreign_note;
  begin perform public.ab_guest_note(token,other,'Test listener','Wrong mix',1.0); raise exception 'Cross-track comment accepted'; exception when no_data_found then null; end;
  if (select change_note from public.ab_versions where id=original) <> '' then raise exception 'Missing note did not default to empty'; end if;
  if exists(select 1 from public.ab_revision_feedback) then raise exception 'Old clients unexpectedly linked feedback'; end if;
  foreach bad_ref in array array[sibling_note::text,foreign_note::text,gen_random_uuid()::text,'malformed'] loop
    begin
      perform public.ab_finish_upload(alice,revision,track,alice||'/'||revision||'.wav',details || jsonb_build_object('addressed_comment_id',bad_ref));
      raise exception 'Invalid revision feedback accepted';
    exception when sqlstate 'AB001' then null;
    end;
  end loop;
  begin
    perform public.ab_finish_upload(alice,revision,null,alice||'/'||revision||'.wav',details || jsonb_build_object('addressed_comment_id',source_note));
    raise exception 'First upload accepted feedback reference';
  exception when sqlstate 'AB001' then null;
  end;
  if exists(select 1 from public.ab_versions where id=revision) or (select count(*) from public.ab_tracks) <> 3 then
    raise exception 'Invalid feedback reference partially saved an upload';
  end if;
  begin
    perform public.ab_finish_upload(alice,revision,track,alice||'/'||revision||'.wav',details || jsonb_build_object('change_note',repeat('x',501)));
    raise exception 'Oversized change note accepted';
  exception when check_violation then null;
  end;
  if (select current_version_id from public.ab_tracks where id=track) <> original then raise exception 'Invalid revision changed current mix'; end if;
  perform public.ab_finish_upload(alice,revision,track,alice||'/'||revision||'.wav',details || jsonb_build_object('change_note','  Drier snare  ','addressed_comment_id',source_note));
  if (select change_note from public.ab_versions where id=revision) <> 'Drier snare' then raise exception 'Revision note missing'; end if;
  update public.ab_versions set change_note='Shorter snare decay' where id=revision;
  perform public.ab_finish_upload(alice,revision,track,alice||'/'||revision||'.wav',details);
  if (select change_note from public.ab_versions where id=revision) <> 'Shorter snare decay' then raise exception 'Upload replay overwrote note edit'; end if;
  if (select comment_id from public.ab_revision_feedback where version_id=revision) is distinct from source_note then raise exception 'Revision lost its feedback reference'; end if;
  if not exists(select 1 from public.ab_comments where id=source_note and version_id=original and time=1 and not resolved) then raise exception 'Source note changed on linking'; end if;
  if (select current_version_id from public.ab_tracks where id=track) <> revision or (select count(*) from public.ab_comments where version_id=original) <> 1 then raise exception 'Revision continuity failed'; end if;
  if (select approved_version_id from public.ab_track_approvals where track_id=track) is distinct from original then
    raise exception 'Revision changed approval of its source';
  end if;
  begin
    perform public.ab_set_approval(bob,track,revision,original);
    raise exception 'Another owner changed approval';
  exception when no_data_found then null;
  end;
  begin
    perform public.ab_set_approval(alice,track,sibling_mix,original);
    raise exception 'Selected a mix belonging to another track';
  exception when sqlstate 'AB003' then null;
  end;
  begin
    perform public.ab_set_approval(alice,track,other,original);
    raise exception 'Selected a mix belonging to another producer';
  exception when sqlstate 'AB003' then null;
  end;
  begin
    update public.ab_track_approvals set approved_version_id=sibling_mix where track_id=track;
    raise exception 'Database allowed a cross-track approval';
  exception when foreign_key_violation then null;
  end;
  perform public.ab_set_approval(alice,track,revision,original);
  if public.ab_set_approval(alice,track,revision,original) is distinct from revision then raise exception 'Approval retry failed'; end if;
  begin
    perform public.ab_set_approval(alice,track,null,original);
    raise exception 'Stale removal overwritten';
  exception when sqlstate 'AB002' then null;
  end;
  if (select approved_version_id from public.ab_track_approvals where track_id=track) is distinct from revision then raise exception 'Failed request changed approval'; end if;
  if public.ab_set_approval(alice,track,null,revision) is not null or public.ab_set_approval(alice,track,null,revision) is not null then raise exception 'Failed to clear approval'; end if;
  if exists(select 1 from public.ab_track_approvals where track_id=track) then raise exception 'Stale approval after removal'; end if;
  if not exists(select 1 from public.ab_tracks where id=track and current_version_id=revision and share_token=token) then raise exception 'Approval changed playback target or share link'; end if;
  perform public.ab_share(alice,track,false);
  begin perform public.ab_guest_note(token,original,'Test listener','Revoked link',1.0); raise exception 'Revoked comment accepted'; exception when no_data_found then null; end;
end $$;
-- Filing, a project upload and a retry use the same sequence, even across moves.
do $$
declare alice uuid := '00000000-0000-4000-8000-000000000001'; bob uuid := '00000000-0000-4000-8000-000000000002';
  first_id uuid; second_id uuid; attached uuid; project_a uuid; project_b uuid;
  mix uuid := '10000000-0000-4000-8000-000000000004';
  details jsonb := jsonb_build_object('size',4096,'duration',2,'filename','seq.wav','mime','audio/wav','title','Seq','peaks',to_jsonb(array_fill(0,array[160])));
begin
  select track_id into first_id from public.ab_versions where id='10000000-0000-4000-8000-000000000001';
  select track_id into second_id from public.ab_versions where id='10000000-0000-4000-8000-000000000003';
  insert into public.ab_projects(owner_id,name) values(alice,'A') returning id into project_a;
  insert into public.ab_projects(owner_id,name) values(alice,'B') returning id into project_b;
  update public.ab_tracks set project_id=project_a where id=first_id;
  update public.ab_tracks set project_id=project_a where id=second_id;
  perform public.ab_reorder_project(alice,project_a,array[first_id,second_id],array[second_id,first_id]);
  attached := public.ab_finish_project_upload(alice,mix,project_a,alice||'/'||mix||'.wav',details);
  if (select track_ids from public.ab_projects where id=project_a) <> array[second_id,first_id,attached] then
    raise exception 'Project upload did not append'; end if;
  begin
    perform public.ab_reorder_project(alice,project_a,array[first_id,second_id],array[second_id,first_id]);
    raise exception 'Stale membership accepted'; exception when sqlstate 'AB004' then null;
  end;
  begin
    perform public.ab_reorder_project(bob,project_a,array[second_id,first_id,attached],array[attached,second_id,first_id]);
    raise exception 'Another owner changed the order'; exception when no_data_found then null;
  end;
  update public.ab_tracks set project_id=project_b where id=attached;
  perform public.ab_finish_project_upload(alice,mix,project_a,alice||'/'||mix||'.wav',details);
  if (select track_ids from public.ab_projects where id=project_a) <> array[second_id,first_id]
    or (select track_ids from public.ab_projects where id=project_b) <> array[attached] then
    raise exception 'Upload retry changed either project'; end if;
  if public.ab_reorder_project(alice,project_a,array[first_id,second_id],array[second_id,first_id]) <> array[second_id,first_id] then
    raise exception 'Idempotent reorder failed'; end if;
end $$;
-- Public listening follows the order and the latest mix, independently of track links.
do $$
declare alice uuid := '00000000-0000-4000-8000-000000000001'; bob uuid := '00000000-0000-4000-8000-000000000002';
  original uuid := '10000000-0000-4000-8000-000000000001'; latest uuid := '10000000-0000-4000-8000-000000000002';
  sibling uuid := '10000000-0000-4000-8000-000000000003'; outside_mix uuid := '10000000-0000-4000-8000-000000000004';
  foreign_mix uuid := '20000000-0000-4000-8000-000000000001'; a uuid; b uuid; ids uuid[]; token uuid; replacement uuid;
  state jsonb; manifest jsonb; listener_track jsonb;
begin
  select id, track_ids into a, ids from public.ab_projects where owner_id=alice and name='A';
  select id into b from public.ab_projects where owner_id=alice and name='B';
  if exists(select 1 from public.ab_projects where share_token is not null or share_revision <> 0) then
    raise exception 'Project link enabled by default'; end if;
  begin
    perform public.ab_set_project_share(bob,a,true,0); raise exception 'Another owner enabled the project link';
  exception when no_data_found then null; end;
  state := public.ab_set_project_share(alice,a,true,0);
  token := (state->>'share_token')::uuid;
  if token is null or state->>'share_revision' <> '1' or public.ab_set_project_share(alice,a,true,0) <> state then
    raise exception 'Enable retry did not keep the token'; end if;
  manifest := public.ab_project_manifest(token);
  if manifest->>'name' <> 'A' or jsonb_array_length(manifest->'tracks') <> 2
     or (manifest#>>'{tracks,0,version_id}')::uuid <> sibling or (manifest#>>'{tracks,1,version_id}')::uuid <> latest
     or manifest - 'name' - 'tracks' <> '{}'::jsonb then raise exception 'Wrong manifest or order'; end if;
  for listener_track in select value from jsonb_array_elements(manifest->'tracks') loop
    if listener_track - array['id','title','version_id','label','duration','peaks'] <> '{}'::jsonb then
      raise exception 'Private track metadata in manifest'; end if;
  end loop;
  if public.ab_project_audio_key(token,latest) is distinct from alice||'/'||latest||'.wav'
    or public.ab_project_audio_key(token,original) is not null or public.ab_project_audio_key(token,outside_mix) is not null
    or public.ab_project_audio_key(token,foreign_mix) is not null then raise exception 'Incorrect audio grant'; end if;
  update public.ab_tracks set current_version_id=original where id=ids[2];
  perform public.ab_reorder_project(alice,a,ids,array[ids[2],ids[1]]);
  if (public.ab_project_manifest(token)#>>'{tracks,0,version_id}')::uuid <> original
    or public.ab_project_audio_key(token,latest) is not null then raise exception 'Manifest or grant stale after mix change'; end if;
  update public.ab_tracks set current_version_id=latest where id=ids[2];
  update public.ab_tracks set project_id=b where id=ids[1];
  if jsonb_array_length(public.ab_project_manifest(token)->'tracks') <> 1 or public.ab_project_audio_key(token,sibling) is not null then
    raise exception 'Removed track still available'; end if;
  state := public.ab_set_project_share(alice,a,false,1);
  if state <> '{"share_token":null,"share_revision":2}' or public.ab_set_project_share(alice,a,false,1) <> state
    or public.ab_project_manifest(token) is not null or public.ab_project_audio_key(token,latest) is not null then
    raise exception 'Revocation or retry failed'; end if;
  begin
    perform public.ab_set_project_share(alice,a,true,0); raise exception 'Stale enable revived link';
  exception when sqlstate 'AB006' then null; end;
  replacement := (public.ab_set_project_share(alice,a,true,2)->>'share_token')::uuid;
  if replacement is null or replacement=token or public.ab_project_manifest(token) is not null then
    raise exception 'Re-enabled project reused its link'; end if;
  begin
    perform public.ab_set_project_share(alice,a,false,1); raise exception 'Stale revoke removed replacement link';
  exception when sqlstate 'AB006' then null; end;
  update public.ab_tracks set project_id=b where id=ids[2];
  if public.ab_project_manifest(replacement) is distinct from '{"name":"A","tracks":[]}'::jsonb then
    raise exception 'Empty active project unavailable'; end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$ begin
  if has_function_privilege(current_user,'public.ab_project_audio_key(uuid,uuid)','execute')
    or has_function_privilege(current_user,'public.ab_project_manifest(uuid)','execute')
    or has_function_privilege(current_user,'public.ab_set_project_share(uuid,uuid,boolean,integer)','execute') then
    raise exception 'Untrusted project listener grants'; end if;
  if has_function_privilege(current_user,'public.ab_reorder_project(uuid,uuid,uuid[],uuid[])','execute') then raise exception 'Untrusted project sequence grants'; end if;
  if (select count(*) from public.ab_tracks) <> 1 or (select count(*) from public.ab_versions) <> 1 or (select count(*) from public.ab_comments) <> 1 or exists(select 1 from public.ab_comments where owner_id <> auth.uid()) then raise exception 'Owner isolation failed'; end if;
  if has_function_privilege(current_user,'public.ab_set_approval(uuid,uuid,uuid,uuid)','execute') or has_table_privilege(current_user,'public.ab_track_approvals','select,insert,update,delete') then raise exception 'Untrusted approval grants'; end if;
  if has_table_privilege(current_user,'public.ab_revision_feedback','select,insert,update,delete') then raise exception 'Untrusted direct link grants'; end if;
  if has_function_privilege(current_user,'public.ab_finish_upload(uuid,uuid,uuid,text,jsonb)','execute') or has_table_privilege(current_user,'public.ab_tracks','update') then raise exception 'Untrusted mutation grants'; end if;
end $$;
set local role anon;
do $$ begin
  if has_function_privilege(current_user,'public.ab_project_audio_key(uuid,uuid)','execute')
    or has_function_privilege(current_user,'public.ab_project_manifest(uuid)','execute')
    or has_function_privilege(current_user,'public.ab_set_project_share(uuid,uuid,boolean,integer)','execute') then
    raise exception 'Untrusted project listener grants'; end if;
  if has_function_privilege(current_user,'public.ab_reorder_project(uuid,uuid,uuid[],uuid[])','execute') then raise exception 'Untrusted project sequence grants'; end if;
  if has_function_privilege(current_user,'public.ab_set_approval(uuid,uuid,uuid,uuid)','execute') or has_table_privilege(current_user,'public.ab_track_approvals','select,insert,update,delete') then raise exception 'Untrusted approval grants'; end if;
  if has_table_privilege(current_user,'public.ab_revision_feedback','select,insert,update,delete') then raise exception 'Untrusted anonymous link grants'; end if;
  if has_table_privilege(current_user,'public.ab_tracks','select') or has_function_privilege(current_user,'public.ab_guest_note(uuid,uuid,text,text,double precision)','execute') then raise exception 'Untrusted anonymous grants'; end if;
end $$;

-- The Auth service deletes from auth.users with no application-table grants.
-- A filed track exercises the project-order trigger during the foreign key cascade.
set local role service_role;
do $$
declare alice uuid := '00000000-0000-4000-8000-000000000001'; bob uuid := '00000000-0000-4000-8000-000000000002';
  bob_project uuid; bob_track uuid;
begin
  if not exists(select 1 from public.ab_tracks where owner_id=alice and project_id is not null) then
    raise exception 'Account deletion fixture needs a filed track';
  end if;
  select id into strict bob_track from public.ab_tracks where owner_id=bob;
  insert into public.ab_projects(owner_id,name) values(bob,'Keep') returning id into bob_project;
  update public.ab_tracks set project_id=bob_project where id=bob_track;
end $$;
set local role supabase_auth_admin;
do $$ begin
  if has_table_privilege(current_user,'public.ab_projects','select,update') then
    raise exception 'Auth account deletion must work without project-table access';
  end if;
  delete from auth.users where id='00000000-0000-4000-8000-000000000001';
  if not found then raise exception 'Account deletion did not remove the fixture user'; end if;
end $$;
set constraints all immediate;
set local role service_role;
do $$
declare alice uuid := '00000000-0000-4000-8000-000000000001'; bob uuid := '00000000-0000-4000-8000-000000000002';
begin
  if exists(select 1 from public.ab_projects where owner_id=alice)
    or exists(select 1 from public.ab_tracks where owner_id=alice)
    or exists(select 1 from public.ab_versions where owner_id=alice) then
    raise exception 'Account deletion left project or track data';
  end if;
  if not exists(select 1 from public.ab_tracks t join public.ab_projects p on t.project_id=p.id
    where t.owner_id=bob and p.owner_id=bob and p.track_ids=array[t.id]) then
    raise exception 'Account deletion changed the other producer''s filed track';
  end if;
end $$;
rollback;
