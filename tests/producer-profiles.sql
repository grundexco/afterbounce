-- Disposable database only. All example identities and profile state roll back.
begin;
insert into auth.users (id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.ab_tracks(owner_id,title,share_token) values
('00000000-0000-4000-8000-000000000001','Example mix','10000000-0000-4000-8000-000000000001'),
('00000000-0000-4000-8000-000000000002','Other producer','20000000-0000-4000-8000-000000000001');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
insert into public.ab_profiles(owner_id,artist_name,handle,featured_token)
 values('00000000-0000-4000-8000-000000000001','Night Signal','night-signal','10000000-0000-4000-8000-000000000001');
set local role anon;
do $$ begin
  if has_table_privilege(current_user,'public.ab_profiles','select') or exists (select from public.ab_public_profile('night-signal')) then raise exception 'Private profile visible'; end if;
end $$;
set local role authenticated;
update public.ab_profiles set published=true;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$ begin
  if exists(select from public.ab_profiles) then raise exception 'Read another owner'; end if;
  update public.ab_profiles set published=false where handle='night-signal';
  if found then raise exception 'Edited another owner'; end if;
  begin
    insert into public.ab_profiles(owner_id,artist_name,handle) values('00000000-0000-4000-8000-000000000002','Second producer','night-signal');
    raise exception 'Duplicate handle accepted';
  exception when unique_violation then null; end;
end $$;
set local role anon;
do $$ begin
  if (select featured_title from public.ab_public_profile('NIGHT-SIGNAL')) is distinct from 'Example mix' then raise exception 'Featured mix missing'; end if;
end $$;
reset role;
update public.ab_tracks set share_token=null where owner_id='00000000-0000-4000-8000-000000000001';
do $$ begin
  if exists(select from public.ab_public_profile('night-signal') where featured_token is not null or featured_title is not null) then raise exception 'Revoked mix still visible'; end if;
end $$;
update public.ab_profiles set featured_token='20000000-0000-4000-8000-000000000001' where handle='night-signal';
do $$ begin
  if exists(select from public.ab_public_profile('night-signal') where featured_token is not null or featured_title is not null) then raise exception 'Foreign mix still visible'; end if;
end $$;
update public.ab_profiles set published=false;
do $$ begin
  if exists(select from public.ab_public_profile('night-signal')) then raise exception 'Unpublished profile visible'; end if;
end $$;
rollback;
