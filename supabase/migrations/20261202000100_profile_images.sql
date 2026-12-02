begin;

-- Small, normalized images share the profile's owner policy, revision check and
-- deletion lifecycle. Validate bounds even when an owner uses PostgREST directly.
create function public.ab_profile_jpeg(image bytea, max_bytes int, max_width int, max_height int)
returns boolean language plpgsql immutable strict set search_path = '' as $$
declare
  n int := octet_length(image);
  pos int := 2;
  marker int;
  segment_size int;
  w int;
  h int;
begin
  if n < 16 or n > max_bytes or substring(image from 1 for 2) <> '\xFFD8'::bytea
     or substring(image from n - 1 for 2) <> '\xFFD9'::bytea then return false; end if;
  while pos + 4 < n loop
    if get_byte(image,pos) <> 255 then return false; end if;
    pos := pos + 1;
    while pos < n and get_byte(image,pos) = 255 loop pos := pos + 1; end loop;
    if pos + 2 >= n then return false; end if;
    marker := get_byte(image,pos);
    pos := pos + 1;
    segment_size := get_byte(image,pos) * 256 + get_byte(image,pos + 1);
    if segment_size < 2 or pos + segment_size > n - 2 then return false; end if;
    if marker in (192,193,194) then
      if segment_size < 8 or w is not null then return false; end if;
      h := get_byte(image,pos + 3) * 256 + get_byte(image,pos + 4);
      w := get_byte(image,pos + 5) * 256 + get_byte(image,pos + 6);
      if w not between 1 and max_width or h not between 1 and max_height then return false; end if;
    elsif marker = 218 then
      return w is not null and segment_size >= 6;
    elsif marker not in (196,219,221,224,226,238) then
      return false;
    end if;
    pos := pos + segment_size;
  end loop;
  return false;
end $$;
revoke all on function public.ab_profile_jpeg(bytea,int,int,int) from public;
grant execute on function public.ab_profile_jpeg(bytea,int,int,int) to authenticated, service_role;

alter table public.ab_profiles
  add column avatar_image bytea constraint ab_profiles_avatar_image_check
    check (public.ab_profile_jpeg(avatar_image,98304,512,512)),
  add column banner_image bytea constraint ab_profiles_banner_image_check
    check (public.ab_profile_jpeg(banner_image,262144,1536,768));

-- Keep the existing projection working for older clients. Public HTML only
-- needs display URLs. Image requests recheck publication every time.
create function public.ab_artist_page(profile_handle text)
returns table (artist_name text, handle text, role text, location text, bio text, website text,
  sleeve text, featured_title text, featured_token uuid, avatar_image text, banner_image text)
language sql stable security definer set search_path = '' as $$
  select f.*, case when p.avatar_image is not null then '/u/' || p.handle || '/art/avatar?v=' || p.revision end,
    case when p.banner_image is not null then '/u/' || p.handle || '/art/banner?v=' || p.revision end
  from public.ab_public_profile(profile_handle) f
  join public.ab_profiles p on p.handle = f.handle and p.published;
$$;
create function public.ab_public_profile_image(profile_handle text, image_kind text)
returns bytea language sql stable security definer set search_path = '' as $$
  select case image_kind when 'avatar' then p.avatar_image when 'banner' then p.banner_image end
  from public.ab_profiles p where p.published and p.handle = lower(profile_handle);
$$;
revoke all on function public.ab_artist_page(text), public.ab_public_profile_image(text,text) from public;
grant execute on function public.ab_artist_page(text), public.ab_public_profile_image(text,text) to anon, authenticated, service_role;

commit;
