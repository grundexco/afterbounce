begin;

alter table public.ab_tracks add column allow_comments boolean not null default true;

-- Serialize a listener's note with the producer changing or revoking this link.
create or replace function public.ab_guest_note(token uuid, mix uuid, guest text, note text, at_seconds double precision) returns uuid
language plpgsql set search_path = '' as $$
declare
  account uuid;
  duration double precision;
  may_comment boolean;
  result uuid;
begin
  select v.owner_id, v.duration, t.allow_comments into account, duration, may_comment
    from public.ab_versions v join public.ab_tracks t on t.id=v.track_id
    where v.id=mix and t.share_token=token for update of t;
  if not found then raise exception 'Listening link unavailable' using errcode='P0002'; end if;
  if not may_comment then raise exception 'This link is listen-only' using errcode='AB007'; end if;
  if at_seconds < 0 or at_seconds > duration then raise exception 'Time outside mix' using errcode='22023'; end if;
  if (select count(*) from public.ab_comments where version_id=mix and created_at > now()-interval '1 minute') >= 30 then
    raise exception 'Too many recent notes' using errcode='P0429';
  end if;
  insert into public.ab_comments(owner_id,version_id,author,body,time) values(account,mix,guest,note,at_seconds) returning id into result;
  return result;
end $$;

revoke all on function public.ab_guest_note(uuid,uuid,text,text,double precision) from public, anon, authenticated;
grant execute on function public.ab_guest_note(uuid,uuid,text,text,double precision) to service_role;
commit;
