-- Run only against a disposable Supabase development database after migration.
-- All generated account, track, and storage metadata fixtures roll back.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into storage.objects(bucket_id,name,metadata) values
('afterbounce-audio','00000000-0000-4000-8000-000000000001/10000000-0000-4000-8000-000000000001.wav','{"size":4096,"mimetype":"audio/wav"}'),
('afterbounce-audio','00000000-0000-4000-8000-000000000002/20000000-0000-4000-8000-000000000001.wav','{"size":4096,"mimetype":"audio/wav"}'),
('afterbounce-audio','00000000-0000-4000-8000-000000000001/10000000-0000-4000-8000-000000000002.wav','{"size":4096,"mimetype":"audio/wav"}');
set local role service_role;
do $$
declare alice uuid := '00000000-0000-4000-8000-000000000001'; bob uuid := '00000000-0000-4000-8000-000000000002';
  original uuid := '10000000-0000-4000-8000-000000000001'; revision uuid := '10000000-0000-4000-8000-000000000002'; other uuid := '20000000-0000-4000-8000-000000000001';
  track uuid; bob_track uuid; token uuid; details jsonb := jsonb_build_object('size',4096,'duration',2.000625,'filename','hook.wav','mime','audio/wav','title','Test mix','peaks',to_jsonb(array_fill(0,array[160])));
begin
  track := public.ab_finish_upload(alice,original,null,alice||'/'||original||'.wav',details);
  if public.ab_finish_upload(alice,original,null,alice||'/'||original||'.wav',details) <> track or (select count(*) from public.ab_versions where track_id=track) <> 1 then raise exception 'Retry duplicated mix'; end if;
  bob_track := public.ab_finish_upload(bob,other,null,bob||'/'||other||'.wav',details);
  begin perform public.ab_finish_upload(alice,revision,bob_track,alice||'/'||revision||'.wav',details); raise exception 'Cross-owner revision accepted'; exception when no_data_found then null; end;
  perform public.ab_share(alice,track,true);
  select share_token into token from public.ab_tracks where id=track;
  perform public.ab_guest_note(token,original,'Test listener','Original note',1.0);
  begin perform public.ab_guest_note(token,other,'Test listener','Wrong mix',1.0); raise exception 'Cross-track comment accepted'; exception when no_data_found then null; end;
  if (select change_note from public.ab_versions where id=original) <> '' then raise exception 'Missing note did not default to empty'; end if;
  begin
    perform public.ab_finish_upload(alice,revision,track,alice||'/'||revision||'.wav',details || jsonb_build_object('change_note',repeat('x',501)));
    raise exception 'Oversized change note accepted';
  exception when check_violation then null;
  end;
  if (select current_version_id from public.ab_tracks where id=track) <> original then raise exception 'Invalid revision changed current mix'; end if;
  perform public.ab_finish_upload(alice,revision,track,alice||'/'||revision||'.wav',details || jsonb_build_object('change_note','  Drier snare  '));
  if (select change_note from public.ab_versions where id=revision) <> 'Drier snare' then raise exception 'Revision note missing'; end if;
  update public.ab_versions set change_note='Shorter snare decay' where id=revision;
  perform public.ab_finish_upload(alice,revision,track,alice||'/'||revision||'.wav',details);
  if (select change_note from public.ab_versions where id=revision) <> 'Shorter snare decay' then raise exception 'Upload replay overwrote note edit'; end if;
  if (select current_version_id from public.ab_tracks where id=track) <> revision or (select count(*) from public.ab_comments where version_id=original) <> 1 then raise exception 'Revision continuity failed'; end if;
  perform public.ab_share(alice,track,false);
  begin perform public.ab_guest_note(token,original,'Test listener','Revoked link',1.0); raise exception 'Revoked comment accepted'; exception when no_data_found then null; end;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$ begin
  if (select count(*) from public.ab_tracks) <> 1 or (select count(*) from public.ab_versions) <> 1 or exists(select 1 from public.ab_comments) then raise exception 'Owner isolation failed'; end if;
  if has_function_privilege(current_user,'public.ab_finish_upload(uuid,uuid,uuid,text,jsonb)','execute') or has_table_privilege(current_user,'public.ab_tracks','update') then raise exception 'Untrusted mutation grants'; end if;
end $$;
set local role anon;
do $$ begin
  if has_table_privilege(current_user,'public.ab_tracks','select') or has_function_privilege(current_user,'public.ab_guest_note(uuid,uuid,text,text,double precision)','execute') then raise exception 'Untrusted anonymous grants'; end if;
end $$;
rollback;
