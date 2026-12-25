-- YouTube sign ins belong to a profile, not to the whole JL account: two people on one account
-- (each with their own profile) keep their own Google accounts. Spotify keeps profile ''.
alter table media.music_links add column if not exists profile text not null default '';
alter table media.music_links drop constraint if exists music_links_pkey;
alter table media.music_links add primary key (owner, provider, profile);

drop function if exists media.music_link_read(uuid, text);
drop function if exists media.music_link_write(uuid, text, text, text, timestamptz, text);

create function media.music_link_read(p_owner uuid, p_provider text, p_profile text default '')
returns table(refresh text, access text, access_expires timestamptz, scope text)
language sql stable security definer set search_path to ''
as $$
  with k as (select decrypted_secret as k from vault.decrypted_secrets where name = 'jl_media_secrets_key')
  select extensions.pgp_sym_decrypt(l.refresh_ct, k.k),
         case when l.access_ct is null then null else extensions.pgp_sym_decrypt(l.access_ct, k.k) end,
         l.access_expires, l.scope
  from media.music_links l, k
  where l.owner = p_owner and l.provider = p_provider and l.profile = coalesce(p_profile, '');
$$;

create function media.music_link_write(p_owner uuid, p_provider text, p_refresh text, p_access text,
  p_expires timestamptz, p_scope text, p_profile text default '')
returns void language plpgsql security definer set search_path to ''
as $$
declare
  k text := (select decrypted_secret from vault.decrypted_secrets where name = 'jl_media_secrets_key');
  prof text := coalesce(p_profile, '');
begin
  if p_refresh is null or p_refresh = '' then
    delete from media.music_links where owner = p_owner and provider = p_provider and profile = prof;
    return;
  end if;
  insert into media.music_links (owner, provider, profile, refresh_ct, access_ct, access_expires, scope, updated_at)
  values (p_owner, p_provider, prof, extensions.pgp_sym_encrypt(p_refresh, k),
          case when p_access is null then null else extensions.pgp_sym_encrypt(p_access, k) end,
          p_expires, coalesce(p_scope, ''), now())
  on conflict (owner, provider, profile) do update set
    refresh_ct = excluded.refresh_ct, access_ct = excluded.access_ct,
    access_expires = excluded.access_expires,
    scope = case when excluded.scope = '' then media.music_links.scope else excluded.scope end,
    updated_at = now();
end $$;

revoke all on function media.music_link_read(uuid, text, text) from public, anon, authenticated;
revoke all on function media.music_link_write(uuid, text, text, text, timestamptz, text, text) from public, anon, authenticated;
grant execute on function media.music_link_read(uuid, text, text) to service_role;
grant execute on function media.music_link_write(uuid, text, text, text, timestamptz, text, text) to service_role;

-- A TV's QR: a phone signs in to Google for this owner and profile once, within 15 minutes.
create table if not exists media.music_pairings (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  profile text not null,
  label text not null default '',
  created_at timestamptz not null default now(),
  done_at timestamptz,
  error text
);
alter table media.music_pairings enable row level security;
revoke all on media.music_pairings from anon, authenticated;

grant select, insert, update, delete on media.music_pairings to service_role;
