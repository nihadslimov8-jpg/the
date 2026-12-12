-- ============================================================================
--  SON ZONA — Supabase sxemi (auth + profil + dostluq + otaq sistemi)
--  ---------------------------------------------------------------------------
--  İSTİFADƏ: Supabase Dashboard → SQL Editor → New query → bu faylın HAMISINI
--  yapışdır → RUN.  Skript idempotentdir: təkrar işlətsəniz xəta vermir.
-- ============================================================================

-- ============================================================================
--  0) GENİŞLƏNMƏLƏR
-- ============================================================================
create extension if not exists pgcrypto;

-- ============================================================================
--  1) PROFILES  (auth.users ilə 1-ə-1)
-- ============================================================================
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  username      text not null,
  username_lower text not null,
  avatar        text not null default 'miner',
  color         text not null default '#f2c14e',
  level         integer not null default 1,
  best_wave     integer not null default 0,
  gold          integer not null default 0,
  last_seen_at  timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint profiles_username_len check (char_length(username) between 3 and 16)
);

create unique index if not exists profiles_username_lower_key
  on public.profiles (username_lower);
create index if not exists profiles_last_seen_idx
  on public.profiles (last_seen_at desc);

-- ============================================================================
--  2) FRIEND_REQUESTS  (dostluq sorğuları)
-- ============================================================================
create table if not exists public.friend_requests (
  id           uuid primary key default gen_random_uuid(),
  sender_id    uuid not null references public.profiles (id) on delete cascade,
  receiver_id  uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'pending'
               check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  constraint friend_requests_no_self check (sender_id <> receiver_id)
);

-- bir cüt üçün yalnız BİR gözləyən sorğu
create unique index if not exists friend_requests_pending_uniq
  on public.friend_requests (least(sender_id, receiver_id), greatest(sender_id, receiver_id))
  where status = 'pending';

create index if not exists friend_requests_receiver_idx
  on public.friend_requests (receiver_id, status);
create index if not exists friend_requests_sender_idx
  on public.friend_requests (sender_id, status);

-- ============================================================================
--  3) FRIENDS  (qəbul edilmiş dostluqlar — hər cüt üçün BİR sətir)
-- ============================================================================
create table if not exists public.friends (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  friend_id  uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  constraint friends_no_self check (user_id <> friend_id),
  constraint friends_ordered check (user_id < friend_id)
);

create index if not exists friends_friend_idx on public.friends (friend_id);

-- ============================================================================
--  4) GAME_ROOMS  (oyun otaqları)
-- ============================================================================
create table if not exists public.game_rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  host_id     uuid not null references public.profiles (id) on delete cascade,
  mode        text not null default 'zombie'
              check (mode in ('zombie', 'br', 'dungeon')),
  max_players integer not null default 4 check (max_players between 2 and 10),
  status      text not null default 'open'
              check (status in ('open', 'playing', 'closed')),
  is_private  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists game_rooms_status_idx on public.game_rooms (status, created_at desc);
create index if not exists game_rooms_host_idx on public.game_rooms (host_id);

-- ============================================================================
--  5) ROOM_PLAYERS  (otaqdakı oyunçular)
-- ============================================================================
create table if not exists public.room_players (
  room_id      uuid not null references public.game_rooms (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  is_host      boolean not null default false,
  ready        boolean not null default false,
  joined_at    timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create index if not exists room_players_user_idx on public.room_players (user_id);

-- ============================================================================
--  6) ROOM_INVITES  (dostu otağa dəvət)
-- ============================================================================
create table if not exists public.room_invites (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.game_rooms (id) on delete cascade,
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  invitee_id uuid not null references public.profiles (id) on delete cascade,
  status     text not null default 'pending'
             check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  constraint room_invites_no_self check (inviter_id <> invitee_id)
);

create unique index if not exists room_invites_pending_uniq
  on public.room_invites (room_id, invitee_id)
  where status = 'pending';

create index if not exists room_invites_invitee_idx
  on public.room_invites (invitee_id, status);

-- ============================================================================
--  7) KÖMƏKÇİ FUNKSİYALAR
-- ============================================================================

-- dostluq yoxlaması (RLS-də rekursiyanın qarşısını almaq üçün SECURITY DEFINER)
create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friends f
    where (f.user_id = least(a, b) and f.friend_id = greatest(a, b))
  );
$$;

-- otaq üzvlüyü yoxlaması
create or replace function public.is_room_member(p_room uuid, p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.room_players rp
    where rp.room_id = p_room and rp.user_id = p_user
  ) or exists (
    select 1 from public.game_rooms g
    where g.id = p_room and g.host_id = p_user
  );
$$;

-- "onlayn" = son 70 saniyə ərzində heartbeat
create or replace function public.is_online(p_last_seen timestamptz)
returns boolean
language sql
immutable
as $$
  select coalesce(p_last_seen > (now() - interval '70 seconds'), false);
$$;

-- updated_at triggeri
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated on public.profiles;
create trigger profiles_touch_updated
  before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists game_rooms_touch_updated on public.game_rooms;
create trigger game_rooms_touch_updated
  before update on public.game_rooms
  for each row execute function public.touch_updated_at();

-- username_lower həmişə sinxron qalsın
create or replace function public.sync_username_lower()
returns trigger
language plpgsql
as $$
begin
  new.username_lower := lower(trim(new.username));
  new.username := trim(new.username);
  return new;
end;
$$;

drop trigger if exists profiles_sync_username on public.profiles;
create trigger profiles_sync_username
  before insert or update of username on public.profiles
  for each row execute function public.sync_username_lower();

-- ============================================================================
--  8) YENİ İSTİFADƏÇİ → PROFİL  (auth.users triggeri)
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base       text;
  final_name text;
  avatar     text;
  color      text;
  guard      integer := 0;
begin
  base := lower(regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', ''), '[^a-zA-Z0-9_]', '', 'g'));

  if length(base) < 3 then
    base := 'oyuncu' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;
  base := substr(base, 1, 12);

  avatar := coalesce(nullif(new.raw_user_meta_data ->> 'avatar', ''), 'miner');
  color  := coalesce(nullif(new.raw_user_meta_data ->> 'color', ''), '#f2c14e');

  final_name := base;
  while exists (select 1 from public.profiles p where p.username_lower = lower(final_name)) loop
    guard := guard + 1;
    final_name := substr(base, 1, 9) || (floor(random() * 9000) + 1000)::text;
    exit when guard > 10;
  end loop;

  insert into public.profiles (id, username, username_lower, avatar, color)
  values (new.id, final_name, lower(final_name), avatar, color)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
--  9) RLS-İN AKTİVLƏŞDİRİLMƏSİ
-- ============================================================================
alter table public.profiles        enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friends         enable row level security;
alter table public.game_rooms      enable row level security;
alter table public.room_players    enable row level security;
alter table public.room_invites    enable row level security;

-- ---------------------------------------------------------------- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (true);

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (id = auth.uid());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- --------------------------------------------------------- friend_requests
drop policy if exists friend_requests_select on public.friend_requests;
create policy friend_requests_select on public.friend_requests
  for select to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());

drop policy if exists friend_requests_insert on public.friend_requests;
create policy friend_requests_insert on public.friend_requests
  for insert to authenticated
  with check (sender_id = auth.uid());

drop policy if exists friend_requests_update on public.friend_requests;
create policy friend_requests_update on public.friend_requests
  for update to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid())
  with check (sender_id = auth.uid() or receiver_id = auth.uid());

drop policy if exists friend_requests_delete on public.friend_requests;
create policy friend_requests_delete on public.friend_requests
  for delete to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());

-- ---------------------------------------------------------------- friends
drop policy if exists friends_select on public.friends;
create policy friends_select on public.friends
  for select to authenticated
  using (user_id = auth.uid() or friend_id = auth.uid());

drop policy if exists friends_insert on public.friends;
create policy friends_insert on public.friends
  for insert to authenticated
  with check (user_id = auth.uid() or friend_id = auth.uid());

drop policy if exists friends_delete on public.friends;
create policy friends_delete on public.friends
  for delete to authenticated
  using (user_id = auth.uid() or friend_id = auth.uid());

-- ------------------------------------------------------------- game_rooms
drop policy if exists game_rooms_select on public.game_rooms;
create policy game_rooms_select on public.game_rooms
  for select to authenticated
  using (not is_private or host_id = auth.uid() or public.is_room_member(id));

drop policy if exists game_rooms_insert on public.game_rooms;
create policy game_rooms_insert on public.game_rooms
  for insert to authenticated
  with check (host_id = auth.uid());

drop policy if exists game_rooms_update on public.game_rooms;
create policy game_rooms_update on public.game_rooms
  for update to authenticated
  using (host_id = auth.uid())
  with check (host_id = auth.uid());

drop policy if exists game_rooms_delete on public.game_rooms;
create policy game_rooms_delete on public.game_rooms
  for delete to authenticated
  using (host_id = auth.uid());

-- ------------------------------------------------------------ room_players
drop policy if exists room_players_select on public.room_players;
create policy room_players_select on public.room_players
  for select to authenticated
  using (user_id = auth.uid() or public.is_room_member(room_id));

drop policy if exists room_players_insert on public.room_players;
create policy room_players_insert on public.room_players
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists room_players_update on public.room_players;
create policy room_players_update on public.room_players
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists room_players_delete on public.room_players;
create policy room_players_delete on public.room_players
  for delete to authenticated
  using (user_id = auth.uid() or public.is_room_member(room_id));

-- ------------------------------------------------------------ room_invites
drop policy if exists room_invites_select on public.room_invites;
create policy room_invites_select on public.room_invites
  for select to authenticated
  using (invitee_id = auth.uid() or inviter_id = auth.uid());

drop policy if exists room_invites_insert on public.room_invites;
create policy room_invites_insert on public.room_invites
  for insert to authenticated
  with check (inviter_id = auth.uid() and public.are_friends(inviter_id, invitee_id));

drop policy if exists room_invites_update on public.room_invites;
create policy room_invites_update on public.room_invites
  for update to authenticated
  using (invitee_id = auth.uid() or inviter_id = auth.uid())
  with check (invitee_id = auth.uid() or inviter_id = auth.uid());

drop policy if exists room_invites_delete on public.room_invites;
create policy room_invites_delete on public.room_invites
  for delete to authenticated
  using (invitee_id = auth.uid() or inviter_id = auth.uid());

-- ============================================================================
-- 10) RPC-lər — PROFİL və ONLAYN STATUS
-- ============================================================================

-- heartbeat: son görülmə vaxtını yeniləyir
create or replace function public.touch_presence()
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles set last_seen_at = now() where id = auth.uid();
$$;

-- oyun statistikasını yaz (qızıl, ən yaxşı dalğa)
create or replace function public.sync_stats(p_gold integer, p_best_wave integer, p_level integer)
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles
     set gold      = greatest(0, coalesce(p_gold, gold)),
         best_wave = greatest(best_wave, coalesce(p_best_wave, 0)),
         level     = greatest(1, coalesce(p_level, level)),
         last_seen_at = now()
   where id = auth.uid();
$$;

-- ============================================================================
-- 11) RPC-lər — DOSTLUQ
-- ============================================================================

-- istifadəçi axtarışı: həm username, həm qısa ID ilə
create or replace function public.search_profiles(p_query text, p_limit integer default 12)
returns table (
  id uuid, username text, avatar text, color text,
  level integer, best_wave integer, online boolean,
  relation text, request_id uuid
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  q text := lower(trim(coalesce(p_query, '')));
  me uuid := auth.uid();
begin
  if me is null then
    return;
  end if;
  if length(q) < 2 then
    return;
  end if;

  return query
  select p.id,
         p.username,
         p.avatar,
         p.color,
         p.level,
         p.best_wave,
         (p.last_seen_at > now() - interval '70 seconds') as online,
         case
           when p.id = me then 'self'
           when public.are_friends(me, p.id) then 'friend'
           when exists (select 1 from public.friend_requests r
                        where r.sender_id = me and r.receiver_id = p.id and r.status = 'pending') then 'outgoing'
           when exists (select 1 from public.friend_requests r
                        where r.sender_id = p.id and r.receiver_id = me and r.status = 'pending') then 'incoming'
           else 'none'
         end as relation,
         (select r.id from public.friend_requests r
           where r.status = 'pending'
             and ((r.sender_id = me and r.receiver_id = p.id) or (r.sender_id = p.id and r.receiver_id = me))
           limit 1) as request_id
  from public.profiles p
  where p.id <> me
    and (p.username_lower like '%' || q || '%'
         or p.id::text like q || '%'
         or replace(p.id::text, '-', '') like q || '%')
  order by (p.username_lower = q) desc, (p.last_seen_at > now() - interval '70 seconds') desc, p.username
  limit greatest(1, least(coalesce(p_limit, 12), 30));
end;
$$;

-- dostluq sorğusu göndər (qarşılıqlı sorğu varsa dərhal qəbul et)
create or replace function public.send_friend_request(p_target uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := auth.uid();
  inv    public.friend_requests;
begin
  if me is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  if p_target is null or p_target = me then
    return jsonb_build_object('ok', false, 'error', 'self');
  end if;
  if not exists (select 1 from public.profiles where id = p_target) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if public.are_friends(me, p_target) then
    return jsonb_build_object('ok', false, 'error', 'already_friends');
  end if;

  select * into inv from public.friend_requests r
   where r.status = 'pending'
     and ((r.sender_id = me and r.receiver_id = p_target)
       or (r.sender_id = p_target and r.receiver_id = me))
   limit 1;

  if inv.id is not null then
    if inv.sender_id = p_target then
      -- onlar artıq bizə sorğu göndərib → birbaşa qəbul
      update public.friend_requests
         set status = 'accepted', responded_at = now()
       where id = inv.id;
      insert into public.friends (user_id, friend_id)
      values (least(me, p_target), greatest(me, p_target))
      on conflict do nothing;
      return jsonb_build_object('ok', true, 'status', 'accepted');
    end if;
    return jsonb_build_object('ok', true, 'status', 'pending');
  end if;

  insert into public.friend_requests (sender_id, receiver_id, status)
  values (me, p_target, 'pending');

  return jsonb_build_object('ok', true, 'status', 'pending');
end;
$$;

-- sorğuya cavab ver
create or replace function public.respond_friend_request(p_request uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me  uuid := auth.uid();
  req public.friend_requests;
begin
  if me is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  select * into req from public.friend_requests where id = p_request;
  if req.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if req.receiver_id <> me and req.sender_id <> me then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if req.status <> 'pending' then
    return jsonb_build_object('ok', true, 'status', req.status);
  end if;

  if p_accept then
    update public.friend_requests
       set status = 'accepted', responded_at = now()
     where id = req.id;
    insert into public.friends (user_id, friend_id)
    values (least(req.sender_id, req.receiver_id), greatest(req.sender_id, req.receiver_id))
    on conflict do nothing;
    return jsonb_build_object('ok', true, 'status', 'accepted');
  end if;

  update public.friend_requests
     set status = 'declined', responded_at = now()
   where id = req.id;
  return jsonb_build_object('ok', true, 'status', 'declined');
end;
$$;

-- dostu sil
create or replace function public.remove_friend(p_other uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  delete from public.friends
   where (user_id = least(me, p_other) and friend_id = greatest(me, p_other));
  delete from public.friend_requests
   where status = 'pending'
     and ((sender_id = me and receiver_id = p_other) or (sender_id = p_other and receiver_id = me));
  return jsonb_build_object('ok', true);
end;
$$;

-- dost siyahısı (onlayn statusu + hazırda oturduğu otaqla)
create or replace function public.list_friends()
returns table (
  id uuid, username text, avatar text, color text,
  level integer, best_wave integer, online boolean,
  last_seen_at timestamptz, room_code text, room_mode text
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id,
         p.username,
         p.avatar,
         p.color,
         p.level,
         p.best_wave,
         (p.last_seen_at > now() - interval '70 seconds') as online,
         p.last_seen_at,
         (select g.code from public.game_rooms g
            join public.room_players rp on rp.room_id = g.id
           where rp.user_id = p.id
             and g.status in ('open', 'playing')
             and g.created_at > now() - interval '6 hours'
           order by g.created_at desc limit 1) as room_code,
         (select g.mode from public.game_rooms g
            join public.room_players rp on rp.room_id = g.id
           where rp.user_id = p.id
             and g.status in ('open', 'playing')
             and g.created_at > now() - interval '6 hours'
           order by g.created_at desc limit 1) as room_mode
  from public.friends f
  join public.profiles p
    on p.id = case when f.user_id = auth.uid() then f.friend_id else f.user_id end
  where f.user_id = auth.uid() or f.friend_id = auth.uid()
  order by (p.last_seen_at > now() - interval '70 seconds') desc, p.username;
$$;

-- mənə gələn gözləyən dostluq sorğuları
create or replace function public.list_friend_requests()
returns table (
  request_id uuid, sender_id uuid, username text,
  avatar text, color text, level integer, created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, p.id, p.username, p.avatar, p.color, p.level, r.created_at
  from public.friend_requests r
  join public.profiles p on p.id = r.sender_id
  where r.receiver_id = auth.uid() and r.status = 'pending'
  order by r.created_at desc;
$$;

-- ============================================================================
-- 12) RPC-lər — OTAQLAR
-- ============================================================================

-- otaq yarat (host avtomatik üzv olur; köhnə otaqlar bağlanır)
create or replace function public.create_game_room(p_code text, p_mode text default 'zombie', p_max integer default 4)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_mode text := case when p_mode in ('zombie', 'br', 'dungeon') then p_mode else 'zombie' end;
  v_max  integer := greatest(2, least(coalesce(p_max, 4), 10));
  rid    uuid;
begin
  if me is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  if length(v_code) <> 6 then
    return jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;

  -- eyni istifadəçinin əvvəlki otaqlarını bağla
  update public.game_rooms set status = 'closed' where host_id = me and status <> 'closed';

  begin
    insert into public.game_rooms (code, host_id, mode, max_players, status)
    values (v_code, me, v_mode, v_max, 'open')
    returning id into rid;
  exception when unique_violation then
    -- kod tutulub: mövcud otaq köhnədirsə təmizlə
    delete from public.game_rooms
     where code = v_code and status = 'closed';
    begin
      insert into public.game_rooms (code, host_id, mode, max_players, status)
      values (v_code, me, v_mode, v_max, 'open')
      returning id into rid;
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'error', 'code_taken');
    end;
  end;

  insert into public.room_players (room_id, user_id, is_host, ready)
  values (rid, me, true, true)
  on conflict (room_id, user_id) do update set is_host = true, ready = true, last_seen_at = now();

  return jsonb_build_object('ok', true, 'room_id', rid, 'code', v_code,
                            'mode', v_mode, 'max_players', v_max);
end;
$$;

-- kodla otağa qoşul
create or replace function public.join_game_room(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  room   public.game_rooms;
  cnt    integer;
begin
  if me is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  select * into room from public.game_rooms
   where code = v_code and status in ('open', 'playing')
   order by created_at desc limit 1;

  if room.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  select count(*) into cnt from public.room_players where room_id = room.id;
  if not exists (select 1 from public.room_players where room_id = room.id and user_id = me)
     and cnt >= room.max_players then
    return jsonb_build_object('ok', false, 'error', 'full');
  end if;

  -- başqa otaqlarda qalmasın
  delete from public.room_players
   where user_id = me and room_id <> room.id;

  insert into public.room_players (room_id, user_id, is_host, ready)
  values (room.id, me, room.host_id = me, false)
  on conflict (room_id, user_id) do update set last_seen_at = now();

  return jsonb_build_object('ok', true, 'room_id', room.id, 'code', room.code,
                            'mode', room.mode, 'max_players', room.max_players,
                            'host_id', room.host_id, 'is_host', room.host_id = me);
end;
$$;

-- otaqdan çıx
create or replace function public.leave_game_room(p_room uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me     uuid := auth.uid();
  is_hst boolean;
begin
  if me is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  select is_host into is_hst from public.room_players
   where room_id = p_room and user_id = me;

  delete from public.room_players where room_id = p_room and user_id = me;

  if coalesce(is_hst, false) then
    update public.game_rooms set status = 'closed' where id = p_room and host_id = me;
    delete from public.room_players where room_id = p_room;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

-- açıq otaqlar siyahısı
create or replace function public.list_open_rooms()
returns table (
  room_id uuid, code text, mode text, max_players integer,
  player_count integer, host_name text, host_avatar text, created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select g.id, g.code, g.mode, g.max_players,
         (select count(*)::integer from public.room_players rp where rp.room_id = g.id) as player_count,
         p.username, p.avatar, g.created_at
  from public.game_rooms g
  join public.profiles p on p.id = g.host_id
  where g.status = 'open'
    and g.is_private = false
    and g.created_at > now() - interval '6 hours'
    and (select count(*) from public.room_players rp where rp.room_id = g.id) < g.max_players
  order by g.created_at desc
  limit 20;
$$;

-- dostu otağa dəvət et
create or replace function public.invite_friend_to_room(p_room uuid, p_invitee uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  if not public.are_friends(me, p_invitee) then
    return jsonb_build_object('ok', false, 'error', 'not_friends');
  end if;
  if not exists (select 1 from public.game_rooms where id = p_room and status in ('open', 'playing')) then
    return jsonb_build_object('ok', false, 'error', 'no_room');
  end if;
  if exists (select 1 from public.room_players where room_id = p_room and user_id = p_invitee) then
    return jsonb_build_object('ok', false, 'error', 'already_in');
  end if;

  insert into public.room_invites (room_id, inviter_id, invitee_id, status)
  values (p_room, me, p_invitee, 'pending')
  on conflict (room_id, invitee_id) where status = 'pending'
  do update set created_at = now();

  return jsonb_build_object('ok', true);
end;
$$;

-- dəvətə cavab ver (qəbul edərsə otaq kodu qaytarılır)
create or replace function public.respond_room_invite(p_invite uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me   uuid := auth.uid();
  inv  public.room_invites;
  rm   public.game_rooms;
begin
  if me is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  select * into inv from public.room_invites where id = p_invite;
  if inv.id is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if inv.invitee_id <> me then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  select * into rm from public.game_rooms where id = inv.room_id;
  if rm.id is null or rm.status = 'closed' then
    update public.room_invites set status = 'expired' where id = inv.id;
    return jsonb_build_object('ok', false, 'error', 'room_closed');
  end if;

  if not p_accept then
    update public.room_invites set status = 'declined' where id = inv.id;
    return jsonb_build_object('ok', true, 'status', 'declined');
  end if;

  update public.room_invites set status = 'accepted' where id = inv.id;

  return jsonb_build_object('ok', true, 'status', 'accepted',
                            'room_id', rm.id, 'code', rm.code,
                            'mode', rm.mode, 'max_players', rm.max_players);
end;
$$;

-- mənə gələn gözləyən otaq dəvətləri
create or replace function public.list_room_invites()
returns table (
  invite_id uuid, room_id uuid, code text, mode text,
  inviter_id uuid, inviter_name text, created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select i.id, g.id, g.code, g.mode, p.id, p.username, i.created_at
  from public.room_invites i
  join public.game_rooms g on g.id = i.room_id
  join public.profiles p on p.id = i.inviter_id
  where i.invitee_id = auth.uid()
    and i.status = 'pending'
    and g.status in ('open', 'playing')
  order by i.created_at desc;
$$;

-- otağın üzvləri
create or replace function public.list_room_members(p_room uuid)
returns table (user_id uuid, username text, avatar text, color text, is_host boolean, joined_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select rp.user_id, p.username, p.avatar, p.color, rp.is_host, rp.joined_at
  from public.room_players rp
  join public.profiles p on p.id = rp.user_id
  where rp.room_id = p_room
  order by rp.is_host desc, rp.joined_at;
$$;

-- ============================================================================
-- 13) İCAZƏLƏR
-- ============================================================================
grant usage on schema public to authenticated;

grant select, insert, update, delete on public.profiles        to authenticated;
grant select, insert, update, delete on public.friend_requests to authenticated;
grant select, insert, update, delete on public.friends         to authenticated;
grant select, insert, update, delete on public.game_rooms      to authenticated;
grant select, insert, update, delete on public.room_players    to authenticated;
grant select, insert, update, delete on public.room_invites    to authenticated;

grant execute on function public.touch_presence()                            to authenticated;
grant execute on function public.sync_stats(integer, integer, integer)       to authenticated;
grant execute on function public.search_profiles(text, integer)              to authenticated;
grant execute on function public.send_friend_request(uuid)                   to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean)       to authenticated;
grant execute on function public.remove_friend(uuid)                         to authenticated;
grant execute on function public.list_friends()                              to authenticated;
grant execute on function public.list_friend_requests()                      to authenticated;
grant execute on function public.create_game_room(text, text, integer)       to authenticated;
grant execute on function public.join_game_room(text)                        to authenticated;
grant execute on function public.leave_game_room(uuid)                       to authenticated;
grant execute on function public.list_open_rooms()                           to authenticated;
grant execute on function public.invite_friend_to_room(uuid, uuid)           to authenticated;
grant execute on function public.respond_room_invite(uuid, boolean)         to authenticated;
grant execute on function public.list_room_invites()                         to authenticated;
grant execute on function public.list_room_members(uuid)                     to authenticated;
grant execute on function public.are_friends(uuid, uuid)                     to authenticated;
grant execute on function public.is_room_member(uuid, uuid)                  to authenticated;

-- ============================================================================
-- 14) REALTIME  (canlı bildirişlər)
-- ============================================================================
alter table public.profiles        replica identity full;
alter table public.friend_requests replica identity full;
alter table public.friends         replica identity full;
alter table public.game_rooms      replica identity full;
alter table public.room_players    replica identity full;
alter table public.room_invites    replica identity full;

do $$
begin
  begin
    alter publication supabase_realtime add table public.friend_requests;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.friends;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.room_invites;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.game_rooms;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.room_players;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.profiles;
  exception when others then null;
  end;
end $$;

-- ============================================================================
-- 15) KÖHNƏ OTAQLARIN TƏMİZLƏNMƏSİ
-- ============================================================================
create or replace function public.cleanup_stale_rooms()
returns void
language sql
security definer
set search_path = public
as $$
  update public.game_rooms
     set status = 'closed'
   where status in ('open', 'playing')
     and created_at < now() - interval '6 hours';
$$;

grant execute on function public.cleanup_stale_rooms() to authenticated;

-- ============================================================================
--  SON
-- ============================================================================
