-- Run in a disposable fixture database after the profile migrations.
begin;
insert into auth.users (id) values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
insert into public.ab_profiles(owner_id,artist_name,handle,avatar_image,banner_image)
values(auth.uid(),'Studio Fixture','studio-fixture',decode('/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAgb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCDAJPP/9k=','base64'),decode('/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAgb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCDAJPP/9k=','base64'));

do $$
declare sample bytea := (select avatar_image from public.ab_profiles);
begin
  if public.ab_profile_jpeg(sample,32,512,512) or public.ab_profile_jpeg(sample,98304,1,1) then
    raise exception 'Size limits were ignored';
  end if;
  begin
    update public.ab_profiles set avatar_image='\x0102';
    raise exception 'Invalid image accepted';
  exception when check_violation then null; end;
end $$;

set local role anon;
do $$ begin
  if exists(select from public.ab_artist_page('studio-fixture')) or
     public.ab_public_profile_image('studio-fixture','avatar') is not null then
    raise exception 'Private artwork visible';
  end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$ begin
  if exists(select avatar_image from public.ab_profiles) then raise exception 'Other producer can see images'; end if;
  update public.ab_profiles set avatar_image=null;
  if found then raise exception 'Other producer can change images'; end if;
end $$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
update public.ab_profiles set published=true,revision=2 where revision=1;
update public.ab_profiles set avatar_image=null where revision=1;
set local role anon;
do $$ begin
  if (select avatar_image from public.ab_artist_page('STUDIO-FIXTURE')) is distinct from '/u/studio-fixture/art/avatar?v=2'
     or octet_length(public.ab_public_profile_image('studio-fixture','avatar')) is distinct from 269
     or octet_length(public.ab_public_profile_image('studio-fixture','banner')) is distinct from 269
     or public.ab_public_profile_image('studio-fixture','other') is not null then
    raise exception 'Public artwork projection mismatch';
  end if;
end $$;
set local role authenticated;
update public.ab_profiles set avatar_image=null, revision=3 where revision=2;
set local role anon;
do $$ begin
  if (select avatar_image from public.ab_artist_page('studio-fixture')) is not null
     or public.ab_public_profile_image('studio-fixture','avatar') is not null
     or public.ab_public_profile_image('studio-fixture','banner') is null then raise exception 'Removal mismatch'; end if;
end $$;
set local role authenticated;
update public.ab_profiles set published=false;
set local role anon;
do $$ begin
  if public.ab_public_profile_image('studio-fixture','banner') is not null then raise exception 'Unpublished banner visible'; end if;
end $$;
rollback;
