-- Eaveslight: accounts, rooms and conversation.
-- Browsers can call one function, public.cafe(what, q, win). They cannot touch any table.
-- News goes out over private Realtime channels: 'desk:<session>:<window>' to one visitor,
-- 'walk:<pass>' from one visitor to the people in the same room.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema cafe;

create table cafe.users (
  id bigint generated always as identity primary key, username text not null check (username ~ '^[A-Za-z0-9][A-Za-z0-9_]{2,19}$'),
  password text not null, created_at timestamptz not null default now(), last_seen timestamptz not null default now());
create unique index users_name on cafe.users (lower(username));
-- one row per signed-in browser; an ended session keeps its row, without a user, until it is swept up
create table cafe.sessions (
  auth_id uuid primary key references auth.users on delete cascade, user_id bigint references cafe.users on delete set null,
  created_at timestamptz not null default now(), expires_at timestamptz not null default now() + interval '30 days');
create index sessions_user on cafe.sessions (user_id);
create table cafe.profiles (
  user_id bigint primary key references cafe.users on delete cascade, name text not null check (char_length(name) between 1 and 24),
  bio text not null default '', interests jsonb not null default '[]', status text not null default '',
  presence text not null default 'available' check (presence in ('available', 'away', 'dnd')), takes_requests boolean not null default true, look jsonb not null);
create table cafe.rooms (
  id bigint generated always as identity primary key, code text not null unique, name text not null, kind text not null check (kind in ('public', 'private')),
  capacity int not null check (capacity between 2 and 12), owner_id bigint references cafe.users on delete set null, created_at timestamptz not null default now(),
  light text not null default 'dusk', raining boolean not null default true, music boolean not null default false);
create index rooms_owner on cafe.rooms (owner_id);
create table cafe.seats (id text primary key, x real not null, z real not null, rot real not null);
create table cafe.talks (id bigint generated always as identity primary key);
-- who is inside right now
create table cafe.places (
  user_id bigint primary key references cafe.users on delete cascade, room_id bigint not null references cafe.rooms on delete cascade,
  auth_id uuid not null, win text not null, pass uuid not null unique default gen_random_uuid(),
  x real not null, z real not null, h real not null, n int not null default 0, budget real not null default 5, moved_at timestamptz not null default clock_timestamp(),
  seat text references cafe.seats, stand_x real, stand_z real, here boolean not null default true, beat timestamptz not null default clock_timestamp(),
  talk bigint references cafe.talks on delete set null, last_text text, last_text_at timestamptz, unique (room_id, seat), check ((seat is null) = (stand_x is null)));
create index places_talk on cafe.places (talk);
create index places_beat on cafe.places (beat);
create table cafe.asks (
  asker bigint not null references cafe.places on delete cascade, asked bigint not null references cafe.places on delete cascade, until timestamptz not null, primary key (asker, asked));
create index asks_asked on cafe.asks (asked);
create table cafe.acquaintances (
  low bigint not null references cafe.users on delete cascade, high bigint not null references cafe.users on delete cascade, since timestamptz not null default now(), primary key (low, high), check (low < high));
create index acquaintances_high on cafe.acquaintances (high);
create table cafe.blocks (
  blocker bigint not null references cafe.users on delete cascade, blocked bigint not null references cafe.users on delete cascade, created_at timestamptz not null default now(), primary key (blocker, blocked), check (blocker <> blocked));
create index blocks_blocked on cafe.blocks (blocked);
create table cafe.reports (
  id bigint generated always as identity primary key, reporter bigint references cafe.users on delete set null, reported bigint not null references cafe.users on delete cascade,
  reason text not null check (reason in ('rude', 'spam', 'name', 'unsafe', 'other')), detail text not null default '', room_id bigint references cafe.rooms on delete set null,
  created_at timestamptz not null default now(), handled_at timestamptz);
create index reports_reporter on cafe.reports (reporter);
create index reports_reported on cafe.reports (reported);
create index reports_room on cafe.reports (room_id);
create table cafe.conversations (
  id bigint generated always as identity primary key, low bigint not null references cafe.users on delete cascade, high bigint not null references cafe.users on delete cascade,
  low_read bigint not null default 0, high_read bigint not null default 0, unique (low, high), check (low < high));
create index conversations_high on cafe.conversations (high);
create table cafe.messages (
  id bigint generated always as identity primary key, room_id bigint references cafe.rooms on delete cascade, conversation_id bigint references cafe.conversations on delete cascade,
  sender_id bigint not null references cafe.users on delete cascade, body text not null check (char_length(body) between 1 and 280), created_at timestamptz not null default now(),
  check ((room_id is null) <> (conversation_id is null)));
create index messages_room on cafe.messages (room_id, id) where room_id is not null;
create index messages_conversation on cafe.messages (conversation_id, id) where conversation_id is not null;
create index messages_sender on cafe.messages (sender_id);
create unlogged table cafe.allowances (key text primary key, left_over real not null, at timestamptz not null);

insert into cafe.rooms (code, name, kind, capacity) values ('HALL', 'The front room', 'public', 6);

-- Nothing here is reachable from a browser even if the schema were exposed by mistake.
do $$ declare t text; begin for t in select tablename from pg_tables where schemaname = 'cafe' loop execute format('alter table cafe.%I enable row level security', t); end loop; end $$;

------------------------------------------------------------------ small tools
create function cafe.no(why text) returns jsonb language sql immutable set search_path = '' as $$ select jsonb_build_object('ok', false, 'error', why) $$;
create function cafe.ms(t timestamptz) returns bigint language sql immutable set search_path = '' as $$ select floor(extract(epoch from t) * 1000)::bigint $$;
create function cafe.num(v jsonb) returns double precision language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' and abs(v::numeric) < 1e12 then v::double precision end $$;
create function cafe.whole(v jsonb) returns bigint language sql immutable set search_path = '' as $$
  select case when cafe.num(v) = floor(cafe.num(v)) then cafe.num(v)::bigint end $$;

-- `burst` at once, then one more every `every` milliseconds
create function cafe.take(k text, burst real, every real) returns boolean language plpgsql set search_path = '' as $$
declare got real;
begin
  insert into cafe.allowances as a (key, left_over, at) values (k, burst - 1, clock_timestamp())
  on conflict (key) do update set at = clock_timestamp(), left_over = (select case when v >= 1 then v - 1 else v - 1000 end
    from (select least(burst, a.left_over + extract(epoch from clock_timestamp() - a.at) * 1000 / every) as v) s)
  returning left_over into got;
  if got < -1 then update cafe.allowances set left_over = got + 1000 where key = k; return false; end if;
  return true;
end $$;
create function cafe.used_up(k text, burst real, every real) returns boolean language sql set search_path = '' as $$
  select coalesce((select least(burst, left_over + extract(epoch from clock_timestamp() - at) * 1000 / every) < 1 from cafe.allowances where key = k), false) $$;

-- text as it will be stored: no control or invisible characters, no edges, no huge gaps. Null when too long.
create function cafe.tidy(v jsonb, longest int, lines boolean default false) returns text language plpgsql immutable set search_path = '' as $$
declare t text;
begin
  if jsonb_typeof(v) is distinct from 'string' then return null; end if;
  t := v #>> '{}';
  if char_length(t) > longest * 4 then return null; end if;
  t := regexp_replace(normalize(t, NFC), '[\u0001-\u0009\u000b-\u001f\u007f-\u009f\u200b\u2028-\u202e\u2060-\u2069\ufeff]', ' ', 'g');
  if lines then t := regexp_replace(regexp_replace(t, '\n{3,}', E'\n\n', 'g'), '[ \t]{3,}', '  ', 'g'); else t := regexp_replace(t, '\s+', ' ', 'g'); end if;
  t := regexp_replace(t, '^\s+|\s+$', '', 'g');
  return case when char_length(t) <= longest then t end;
end $$;
-- the shape of a look; which styles exist is known to the browsers, which will not draw one they do not have
create function cafe.is_look(v jsonb) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(v) = 'object' and (select count(*) = 10 from jsonb_object_keys(case when jsonb_typeof(v) = 'object' then v else '{}' end)) and coalesce(v ->> 'body' in ('f', 'm'), false)
    and (select bool_and(coalesce(jsonb_typeof(v -> k) = 'string' and v ->> k ~ '^[a-z]{0,16}$', false)) from unnest(array['head', 'fit', 'glasses', 'hat', 'neck']) k)
    and (select bool_and(coalesce(cafe.whole(v -> k) between 0 and 40, false)) from unnest(array['skin', 'hair', 'top', 'bottom']) k) $$;

create function cafe.hashed(password text) returns text language sql set search_path = '' as $$
  select extensions.crypt(encode(extensions.digest(normalize(password, NFKC), 'sha256'), 'hex'), extensions.gen_salt('bf', 10)) $$;
create function cafe.fits_hash(password text, hash text) returns boolean language sql set search_path = '' as $$
  select extensions.crypt(encode(extensions.digest(normalize(password, NFKC), 'sha256'), 'hex'), hash) = hash $$;
create function cafe.address() returns text language sql stable set search_path = '' as $$
  select coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), '?') from (select nullif(current_setting('request.headers', true), '')::jsonb as h) s $$;
create function cafe.who() returns bigint language sql stable set search_path = '' as $$
  select user_id from cafe.sessions where auth_id = (select auth.uid()) and expires_at > now() $$;

create function cafe.has_blocked(a bigint, b bigint) returns boolean language sql stable set search_path = '' as $$ select exists (select 1 from cafe.blocks where blocker = a and blocked = b) $$;
create function cafe.apart(a bigint, b bigint) returns boolean language sql stable set search_path = '' as $$ select cafe.has_blocked(a, b) or cafe.has_blocked(b, a) $$;
create function cafe.know(a bigint, b bigint) returns boolean language sql stable set search_path = '' as $$ select exists (select 1 from cafe.acquaintances where low = least(a, b) and high = greatest(a, b)) $$;
create function cafe.may_write(a bigint, b bigint) returns boolean language sql stable set search_path = '' as $$ select a <> b and cafe.know(a, b) and not cafe.apart(a, b) $$;
create function cafe.far(a cafe.places, b cafe.places) returns double precision language sql immutable set search_path = '' as $$ select sqrt((a.x - b.x) ^ 2 + (a.z - b.z) ^ 2) $$;

create function cafe.own(u bigint) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'username', a.username, 'name', p.name, 'status', p.status, 'presence', p.presence, 'bio', p.bio, 'interests', p.interests, 'takesRequests', p.takes_requests, 'look', p.look)
  from cafe.users a join cafe.profiles p on p.user_id = a.id where a.id = u $$;
create function cafe.shown(p cafe.places) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'username', a.username, 'name', f.name, 'status', f.status, 'presence', f.presence, 'look', f.look, 'x', p.x, 'z', p.z, 'h', p.h, 'n', p.n, 'pass', p.pass,
    'seat', p.seat, 'stand', case when p.seat is not null then jsonb_build_object('x', p.stand_x, 'z', p.stand_z) end, 'here', p.here)
  from cafe.users a join cafe.profiles f on f.user_id = a.id where a.id = p.user_id $$;
create function cafe.info(r cafe.rooms) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'code', r.code, 'name', r.name, 'kind', r.kind, 'capacity', r.capacity, 'count', (select count(*) from cafe.places p where p.room_id = r.id and p.beat > clock_timestamp() - interval '25 seconds')) $$;
create function cafe.my_rooms(u bigint) returns jsonb language sql stable set search_path = '' as $$ select coalesce(jsonb_agg(cafe.info(r) order by r.id desc), '[]') from cafe.rooms r where r.owner_id = u $$;

------------------------------------------------------------------ news
-- `r` lets a browser ignore news about a room it has just left
create function cafe.tell(whom bigint[], ev text, args jsonb) returns void language plpgsql set search_path = '' as $$
declare p record;
begin
  for p in select auth_id, win, room_id from cafe.places where user_id = any (whom) loop
    perform realtime.send(jsonb_build_object('r', p.room_id, 'a', args), ev, 'desk:' || p.auth_id || ':' || p.win, true);
  end loop;
end $$;
create function cafe.others(p cafe.places) returns bigint[] language sql stable set search_path = '' as $$ select coalesce(array_agg(user_id), '{}') from cafe.places where room_id = p.room_id and user_id <> p.user_id $$;
create function cafe.name_of(u bigint) returns text language sql stable set search_path = '' as $$ select name from cafe.profiles where user_id = u $$;

create function cafe.talk_members(t bigint) returns bigint[] language sql stable set search_path = '' as $$ select coalesce(array_agg(user_id), '{}') from cafe.places where talk = t $$;
create function cafe.describe(t bigint) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t::text, 'members', jsonb_agg(jsonb_build_object('id', p.user_id, 'name', f.name) order by p.user_id)) from cafe.places p join cafe.profiles f using (user_id) where p.talk = t $$;
create function cafe.quit(u bigint, why text default null) returns void language plpgsql set search_path = '' as $$
declare t bigint; m bigint[]; msg text := cafe.name_of(u) || ' has left the conversation.';
begin
  select talk into t from cafe.places where user_id = u;
  if t is null then return; end if;
  update cafe.places set talk = null where user_id = u;
  perform cafe.tell(array[u], 'talking', jsonb_build_array(null, why));
  m := cafe.talk_members(t);
  if cardinality(m) < 2 then delete from cafe.talks where id = t; perform cafe.tell(m, 'talking', jsonb_build_array(null, msg));
  else perform cafe.tell(m, 'talking', jsonb_build_array(cafe.describe(t), msg)); end if;
end $$;
-- conversations are for people standing or sitting together
create function cafe.earshot(t bigint) returns void language plpgsql set search_path = '' as $$
declare u bigint;
begin
  if t is null then return; end if;
  for u in select user_id from cafe.places where talk = t loop
    if exists (select 1 from cafe.places a where a.user_id = u and a.talk = t and not exists (select 1 from cafe.places b where b.talk = t and b.user_id <> u and cafe.far(a, b) < 5.5)) then
      perform cafe.quit(u, 'You walked out of earshot.'); end if;
  end loop;
end $$;
create function cafe.remove(u bigint) returns void language plpgsql set search_path = '' as $$
declare p cafe.places;
begin
  select * into p from cafe.places where user_id = u; if not found then return; end if;
  perform cafe.quit(u);
  delete from cafe.places where user_id = u;
  update cafe.users set last_seen = now() where id = u;
  perform cafe.tell(cafe.others(p), 'left', jsonb_build_array(u));
end $$;
-- every browser inside knocks every few seconds. Twelve seconds of silence and others are told; after twenty-five the chair is free.
create function cafe.sweep() returns void language plpgsql set search_path = '' as $$
declare p cafe.places;
begin
  for p in select * from cafe.places where beat < clock_timestamp() - interval '12 seconds' loop
    if p.beat < clock_timestamp() - interval '25 seconds' then perform cafe.remove(p.user_id);
    elsif p.here then update cafe.places set here = false where user_id = p.user_id; perform cafe.tell(cafe.others(p), 'away', jsonb_build_array(jsonb_build_object('id', p.user_id, 'here', false))); end if;
  end loop;
end $$;
create function cafe.tidy_up() returns void language plpgsql set search_path = '' as $$
begin
  delete from cafe.messages where room_id is not null and created_at < now() - interval '12 hours';
  delete from cafe.allowances where at < now() - interval '2 hours';
  -- only sign-ins made by this café
  delete from auth.users where id in (select auth_id from cafe.sessions where expires_at < now() or (user_id is null and created_at < now() - interval '1 day'));
end $$;

------------------------------------------------------------------ accounts
create function cafe.start_session(u bigint) returns jsonb language plpgsql set search_path = '' as $$
declare me uuid := auth.uid(); was bigint := cafe.who();
begin
  if was is not null and was <> u then perform cafe.remove(was); end if;
  insert into cafe.sessions (auth_id, user_id) values (me, u) on conflict (auth_id) do update set user_id = u, created_at = now(), expires_at = now() + interval '30 days';
  return jsonb_build_object('me', cafe.own(u), 'rooms', cafe.my_rooms(u));
end $$;
create function cafe.sign_up(q jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare nm text := cafe.tidy(q -> 'name', 24); un text := q ->> 'username'; pw text := q ->> 'password'; u bigint;
begin
  if un is null or un !~ '^[A-Za-z0-9][A-Za-z0-9_]{2,19}$' then return cafe.no('Usernames are 3 to 20 letters, numbers or underscores.'); end if;
  if jsonb_typeof(q -> 'password') is distinct from 'string' or char_length(pw) < 8 then return cafe.no('Use at least 8 characters for the password.'); end if;
  if char_length(pw) > 200 then return cafe.no('That password is too long.'); end if;
  if lower(pw) = lower(un) then return cafe.no('Choose a password that is not your username.'); end if;
  if nm is null then return cafe.no('Your name can be at most 24 characters.'); end if;
  if not cafe.is_look(q -> 'look') then return cafe.no('That look cannot be worn.'); end if;
  if exists (select 1 from cafe.users where lower(username) = lower(un)) then return cafe.no('That username is taken. Try another.'); end if;
  if not cafe.take('signup ' || cafe.address(), 8, 300000) then return cafe.no('Too many new accounts from here. Try again in a few minutes.'); end if;
  begin insert into cafe.users (username, password) values (un, cafe.hashed(pw)) returning id into u;
  exception when unique_violation then return cafe.no('That username is taken. Try another.'); end;
  insert into cafe.profiles (user_id, name, look) values (u, coalesce(nullif(nm, ''), un), q -> 'look');
  return cafe.start_session(u);
end $$;
create function cafe.log_in(q jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare un text := lower(left(coalesce(q ->> 'username', ''), 40)); a cafe.users; good boolean;
begin
  if not (cafe.take('address ' || cafe.address(), 40, 3000) and cafe.take('login ' || cafe.address() || ' ' || un, 6, 30000) and cafe.take('name ' || un, 30, 20000)) then
    return cafe.no('Too many tries. Wait half a minute, then try again.'); end if;
  select * into a from cafe.users where lower(username) = un;
  -- a name that does not exist takes as long as a wrong password
  good := cafe.fits_hash(left(coalesce(q ->> 'password', ''), 201), coalesce(a.password, '$2a$10$CwTycUXWue0Thq9StjUM0uJ8pX1o7uXb1nqkY6mZtq5mXq0o6cW5K'));
  if a.id is null or not good then return cafe.no('That username and password do not match.'); end if;
  return cafe.start_session(a.id);
end $$;
create function cafe.save_me(u bigint, q jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare f cafe.profiles; i jsonb; t text; list text[] := '{}'; p cafe.places;
begin
  if not cafe.take('change ' || u, 20, 2000) then return cafe.no('Too many changes at once. Wait a moment.'); end if;
  select * into f from cafe.profiles where user_id = u;
  if q ? 'look' then if not cafe.is_look(q -> 'look') then return cafe.no('That look cannot be worn.'); end if; f.look := q -> 'look'; end if;
  if q ? 'name' then f.name := cafe.tidy(q -> 'name', 24); if f.name is null then return cafe.no('Your name can be at most 24 characters.'); end if; if f.name = '' then return cafe.no('People need something to call you.'); end if; end if;
  if q ? 'status' then f.status := cafe.tidy(q -> 'status', 60); if f.status is null then return cafe.no('Your status can be at most 60 characters.'); end if; end if;
  if q ? 'bio' then f.bio := cafe.tidy(q -> 'bio', 160, true); if f.bio is null then return cafe.no('Your introduction can be at most 160 characters.'); end if; end if;
  if q ? 'interests' then
    if jsonb_typeof(q -> 'interests') <> 'array' or jsonb_array_length(q -> 'interests') > 6 then return cafe.no('Choose up to 6 interests.'); end if;
    for i in select value from jsonb_array_elements(q -> 'interests') loop
      t := cafe.tidy(i, 24); if t is null then return cafe.no('An interest can be at most 24 characters.'); end if;
      if t <> '' and not t = any (list) then list := list || t; end if;
    end loop;
    f.interests := to_jsonb(list);
  end if;
  if q ? 'presence' then if coalesce(q ->> 'presence', '') not in ('available', 'away', 'dnd') then return cafe.no('That is not something you can be.'); end if; f.presence := q ->> 'presence'; end if;
  if q ? 'takesRequests' then if jsonb_typeof(q -> 'takesRequests') <> 'boolean' then return cafe.no('Choose yes or no.'); end if; f.takes_requests := (q -> 'takesRequests')::boolean; end if;
  update cafe.profiles set name = f.name, bio = f.bio, interests = f.interests, status = f.status, presence = f.presence, takes_requests = f.takes_requests, look = f.look where user_id = u;
  select * into p from cafe.places where user_id = u;
  if found then
    perform cafe.tell(cafe.others(p), 'changed', jsonb_build_array(cafe.shown(p)));
    if p.talk is not null then perform cafe.tell(cafe.talk_members(p.talk), 'talking', jsonb_build_array(cafe.describe(p.talk))); end if;
  end if;
  return jsonb_build_object('me', cafe.own(u));
end $$;
create function cafe.with_password(u bigint, what text, q jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare gone uuid[]; p cafe.places;
begin
  if not cafe.take('password ' || u, 5, 30000) then return cafe.no('Too many tries. Wait half a minute, then try again.'); end if;
  if not cafe.fits_hash(left(coalesce(q ->> 'password', ''), 201), (select password from cafe.users where id = u)) then return cafe.no('That is not your current password.'); end if;
  if what = 'close_account' then perform cafe.remove(u); delete from cafe.users where id = u; return '{}'; end if;
  if jsonb_typeof(q -> 'next') is distinct from 'string' or char_length(q ->> 'next') < 8 then return cafe.no('Use at least 8 characters for the password.'); end if;
  if char_length(q ->> 'next') > 200 then return cafe.no('That password is too long.'); end if;
  update cafe.users set password = cafe.hashed(q ->> 'next') where id = u;
  update cafe.sessions set user_id = null where user_id = u and auth_id <> auth.uid();
  select * into p from cafe.places where user_id = u;
  if found and p.auth_id <> auth.uid() then perform cafe.tell(array[u], 'elsewhere', '[]'); perform cafe.remove(u); end if;
  return '{}';
end $$;
create function cafe.open_room(u bigint, q jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare nm text := cafe.tidy(q -> 'name', 32); c text; r cafe.rooms; letters text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if nm is null then return cafe.no('The name can be at most 32 characters.'); end if;
  if nm = '' then return cafe.no('Give the room a name.'); end if;
  if (select count(*) from cafe.rooms where owner_id = u) >= 5 then return cafe.no('You can keep 5 rooms. Close one first.'); end if;
  if not cafe.take('change ' || u, 20, 2000) then return cafe.no('Too many changes at once. Wait a moment.'); end if;
  loop
    select string_agg(substr(letters, 1 + get_byte(b, i) % 31, 1), '') into c from (select extensions.gen_random_bytes(6) as b) s, generate_series(0, 5) i;
    exit when not exists (select 1 from cafe.rooms where code = c);
  end loop;
  insert into cafe.rooms (code, name, kind, capacity, owner_id) values (c, nm, 'private', 6, u) returning * into r;
  return jsonb_build_object('room', cafe.info(r));
end $$;

------------------------------------------------------------------ in the room
create function cafe.step(p cafe.places, at jsonb) returns cafe.places language plpgsql set search_path = '' as $$
-- at: [x, z, heading, speed, n]. Returns the place as it now is; an impossible step changes nothing.
declare tx float8 := cafe.num(at -> 0); tz float8 := cafe.num(at -> 1); th float8 := cafe.num(at -> 2); tn bigint := cafe.whole(at -> 4); d float8; b float8;
begin
  if jsonb_typeof(at) is distinct from 'array' or tx is null or tz is null or th is null or tn is null or p.seat is not null or tn <= p.n or tn > 2000000000 then return p; end if;
  b := least(5, p.budget + extract(epoch from clock_timestamp() - p.moved_at) * 3.3); d := sqrt((tx - p.x) ^ 2 + (tz - p.z) ^ 2);
  if d > b or abs(tx) > 9 or abs(tz) > 6 then return p; end if;
  update cafe.places set x = tx, z = tz, h = atan2(sin(th), cos(th)), n = tn, budget = b - d, moved_at = clock_timestamp() where user_id = p.user_id returning * into p;
  return p;
end $$;
create function cafe.join_room(u bigint, q jsonb, w text) returns jsonb language plpgsql set search_path = '' as $$
declare c text := upper(coalesce(q ->> 'code', '')); r cafe.rooms; p cafe.places; sx float8; sz float8; k int;
begin
  if c !~ '^[A-Z0-9]{4,8}$' then return cafe.no('That is not a room code. They look like K7QM4X.'); end if;
  if w !~ '^[a-z0-9-]{8,40}$' then return cafe.no('Something went wrong. Try again.'); end if;
  perform cafe.sweep(); if random() < 0.1 then perform cafe.tidy_up(); end if;
  select * into p from cafe.places where user_id = u;
  if c = 'HALL' then
    select * into r from cafe.rooms where id = p.room_id and kind = 'public';
    if not found then select o.* into r from cafe.rooms o where o.kind = 'public' and (select count(*) from cafe.places where room_id = o.id) < o.capacity order by o.id limit 1; end if;
    if r.id is null then
      select count(*) + 1 into k from cafe.rooms where kind = 'public';
      insert into cafe.rooms (code, name, kind, capacity) select 'HALL' || k, 'The front room ' || k, 'public', capacity from cafe.rooms where code = 'HALL' returning * into r;
    end if;
  else
    if cafe.used_up('code ' || u, 10, 20000) then return cafe.no('Too many wrong codes. Wait a minute, then try again.'); end if;
    select * into r from cafe.rooms where code = c;
    if not found then perform cafe.take('code ' || u, 10, 20000); return cafe.no('No room has that code. Check it with whoever sent it.'); end if;
  end if;
  if p.room_id is distinct from r.id and (select count(*) from cafe.places where room_id = r.id) >= r.capacity then return cafe.no(r.name || ' is full. Try again in a little while.'); end if;
  -- the same person in another window: the newest one is the one that counts
  if p.user_id is not null and (p.auth_id <> auth.uid() or p.win <> w) then perform cafe.tell(array[u], 'elsewhere', '[]'); end if;
  if p.room_id = r.id then
    update cafe.places set auth_id = auth.uid(), win = w, n = case when auth_id = auth.uid() and win = w then n else 0 end, here = true, beat = clock_timestamp(), budget = 5, moved_at = clock_timestamp() where user_id = u returning * into p;
    perform cafe.tell(cafe.others(p), 'away', jsonb_build_array(jsonb_build_object('id', u, 'here', true)));
  else
    if p.user_id is not null then perform cafe.remove(u); end if;
    if not exists (select 1 from cafe.places where room_id = r.id) then update cafe.rooms set light = 'dusk', raining = true, music = false where id = r.id returning * into r; end if;
    select 0 + s.dx, 2.75 + s.dz into sx, sz from (values (1, 0, 0), (2, 0.8, 0), (3, -0.8, 0), (4, 0, 0.8), (5, 0.8, 0.8), (6, -0.8, 0.8), (7, 0, 1.6)) s (o, dx, dz)
      where not exists (select 1 from cafe.places a where a.room_id = r.id and (a.x - s.dx) ^ 2 + (a.z - 2.75 - s.dz) ^ 2 < 0.36) order by s.o limit 1;
    insert into cafe.places (user_id, room_id, auth_id, win, x, z, h) values (u, r.id, auth.uid(), w, coalesce(sx, 0), coalesce(sz, 2.75), pi()) returning * into p;
    perform cafe.tell(cafe.others(p), 'arrived', jsonb_build_array(cafe.shown(p)));
  end if;
  return jsonb_build_object('arrival', jsonb_build_object('you', u, 'pass', p.pass, 'room', cafe.info(r),
    'people', (select coalesce(jsonb_agg(cafe.shown(o)), '[]') from cafe.places o where o.room_id = r.id and o.user_id <> u),
    'lines', (select coalesce(jsonb_agg(l order by l ->> 'at', (l ->> 'id')::bigint), '[]') from (select jsonb_build_object('id', m.id, 'from', m.sender_id, 'name', f.name, 'text', m.body, 'at', cafe.ms(m.created_at)) as l
      from cafe.messages m join cafe.profiles f on f.user_id = m.sender_id where m.room_id = r.id and m.created_at > now() - interval '12 hours' and not cafe.apart(u, m.sender_id) order by m.id desc limit 40) s),
    'mood', jsonb_build_object('time', r.light, 'raining', r.raining, 'music', r.music),
    'at', jsonb_build_object('x', p.x, 'z', p.z, 'h', p.h, 'seat', p.seat, 'stand', case when p.seat is not null then jsonb_build_object('x', p.stand_x, 'z', p.stand_z) end)));
end $$;
create function cafe.sit(p cafe.places, q jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare s cafe.seats; sx float8 := cafe.num(q #> '{stand,x}'); sz float8 := cafe.num(q #> '{stand,z}');
begin
  select * into s from cafe.seats where id = q ->> 'seat';
  if not found then return cafe.no('There is no such chair.'); end if;
  if p.seat = s.id then return jsonb_build_object('stand', jsonb_build_object('x', p.stand_x, 'z', p.stand_z)); end if;
  if p.seat is not null then return cafe.no('You are already sitting down.'); end if;
  if not cafe.take('sit ' || p.user_id, 8, 400) then return cafe.no('Slow down a little.'); end if;
  if exists (select 1 from cafe.places where room_id = p.room_id and seat = s.id) then return cafe.no('Somebody is sitting there.'); end if;
  if sqrt((p.x - s.x) ^ 2 + (p.z - s.z) ^ 2) > 1.6 then return cafe.no('You are too far from that chair.'); end if;
  if sx is null or sz is null or sqrt((sx - s.x) ^ 2 + (sz - s.z) ^ 2) > 1 or abs(sx) > 9 or abs(sz) > 6 then return cafe.no('There is no way into that chair.'); end if;
  update cafe.places set seat = s.id, stand_x = sx, stand_z = sz, x = s.x, z = s.z, h = s.rot where user_id = p.user_id;
  perform cafe.tell(cafe.others(p), 'sat', jsonb_build_array(jsonb_build_object('id', p.user_id, 'seat', s.id, 'stand', jsonb_build_object('x', sx, 'z', sz))));
  return jsonb_build_object('stand', jsonb_build_object('x', sx, 'z', sz));
end $$;
-- checks and cleans something about to be said: {text} or a refusal
create function cafe.words(p cafe.places, v jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare t text := cafe.tidy(v, 280, true);
begin
  if t is null then return cafe.no('Keep it under 280 characters.'); end if;
  if t = '' then return cafe.no('Write something first.'); end if;
  if t = p.last_text and p.last_text_at > clock_timestamp() - interval '20 seconds' then return cafe.no('You just said that.'); end if;
  if not cafe.take('talk ' || p.user_id, 5, 1500) then return cafe.no('Too many messages at once. Wait a few seconds.'); end if;
  update cafe.places set last_text = t, last_text_at = clock_timestamp() where user_id = p.user_id;
  return jsonb_build_object('text', t);
end $$;
-- brings two people into one conversation; returns why not, or null
create function cafe.bring_together(asker cafe.places, other cafe.places) returns text language plpgsql set search_path = '' as $$
declare t bigint := coalesce(asker.talk, other.talk); joiner cafe.places := case when asker.talk is not null then other else asker end; m bigint; fresh boolean := t is null;
begin
  if asker.talk = other.talk then return null; end if;
  if not fresh then
    if cardinality(cafe.talk_members(t)) >= 6 then return 'That conversation is already full.'; end if;
    foreach m in array cafe.talk_members(t) loop if cafe.apart(m, joiner.user_id) then return 'You cannot join that conversation.'; end if; end loop;
  end if;
  if joiner.talk is not null then perform cafe.quit(joiner.user_id); end if;
  if fresh then insert into cafe.talks default values returning id into t; end if;
  update cafe.places set talk = t where user_id in (asker.user_id, other.user_id);
  perform cafe.tell(cafe.talk_members(t), 'talking', jsonb_build_array(cafe.describe(t), case when not fresh then cafe.name_of(joiner.user_id) || ' has joined.' end));
  insert into cafe.acquaintances (low, high) values (least(asker.user_id, other.user_id), greatest(asker.user_id, other.user_id)) on conflict do nothing;
  return null;
end $$;
create function cafe.ask_to_talk(p cafe.places, q jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare o cafe.places; f cafe.profiles; e text;
begin
  select * into o from cafe.places where user_id = cafe.whole(q -> 'to') and room_id = p.room_id;
  if not found or o.user_id = p.user_id or not o.here then return cafe.no('They are not here any more.'); end if;
  select * into f from cafe.profiles where user_id = o.user_id;
  if p.talk = o.talk then return cafe.no('You are already talking.'); end if;
  if cafe.has_blocked(p.user_id, o.user_id) then return cafe.no('You have blocked ' || f.name || '. Unblock them first.'); end if;
  if cafe.far(p, o) > 3.8 then return cafe.no('Move a little closer first.'); end if;
  if f.presence = 'dnd' then return cafe.no(f.name || ' does not want to be disturbed.'); end if;
  -- someone who has blocked you and someone who takes no requests look the same from outside
  if not f.takes_requests or cafe.has_blocked(o.user_id, p.user_id) then return cafe.no(f.name || ' is keeping to themselves just now.'); end if;
  delete from cafe.asks where until < clock_timestamp();
  delete from cafe.asks where asker = o.user_id and asked = p.user_id;
  if found then e := cafe.bring_together(o, p); if e is not null then return cafe.no(e); end if; return '{}'; end if;
  if exists (select 1 from cafe.asks where asker = p.user_id and asked = o.user_id) then return cafe.no(f.name || ' has not answered yet.'); end if;
  if not cafe.take('ask ' || p.user_id, 4, 8000) then return cafe.no('You have asked a lot of people. Wait a moment.'); end if;
  insert into cafe.asks values (p.user_id, o.user_id, clock_timestamp() + interval '30 seconds');
  perform cafe.tell(array[o.user_id], 'asked', jsonb_build_array(jsonb_build_object('from', p.user_id, 'name', cafe.name_of(p.user_id))));
  return '{}';
end $$;
create function cafe.answer(p cafe.places, q jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare o cafe.places; waiting boolean; e text;
begin
  select * into o from cafe.places where user_id = cafe.whole(q -> 'from') and room_id = p.room_id;
  delete from cafe.asks where asker = o.user_id and asked = p.user_id and until > clock_timestamp(); waiting := found;
  if not waiting or cafe.apart(p.user_id, o.user_id) then return cafe.no('They are no longer asking.'); end if;
  if q -> 'yes' is distinct from 'true'::jsonb then perform cafe.tell(array[o.user_id], 'declined', jsonb_build_array(jsonb_build_object('by', p.user_id, 'name', cafe.name_of(p.user_id)))); return '{}'; end if;
  if cafe.far(p, o) > 5.5 then return cafe.no(cafe.name_of(o.user_id) || ' has walked away.'); end if;
  e := cafe.bring_together(o, p);
  return case when e is null then '{}' else cafe.no(e) end;
end $$;
create function cafe.card(p cafe.places, q jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare o bigint := cafe.whole(q -> 'id'); hidden boolean;
begin
  if not cafe.take('card ' || p.user_id, 30, 500) then return cafe.no('Slow down a little.'); end if;
  if o is null or not (cafe.know(p.user_id, o) or exists (select 1 from cafe.places where user_id = o and room_id = p.room_id)) then return cafe.no('They are not here any more.'); end if;
  hidden := cafe.has_blocked(o, p.user_id);
  return jsonb_build_object('card', (select jsonb_build_object('id', o, 'username', a.username, 'name', f.name, 'presence', f.presence, 'status', case when hidden then '' else f.status end, 'bio', case when hidden then '' else f.bio end,
    'interests', case when hidden then '[]' else f.interests end, 'known', cafe.know(p.user_id, o), 'blocked', cafe.has_blocked(p.user_id, o), 'takesRequests', f.takes_requests and not hidden) from cafe.users a join cafe.profiles f on f.user_id = a.id where a.id = o));
end $$;

------------------------------------------------------------------ letters
create function cafe.read_up_to(reader bigint, other bigint, upto bigint) returns void language sql set search_path = '' as $$
  update cafe.conversations set low_read = case when reader = low then greatest(low_read, upto) else low_read end, high_read = case when reader = high then greatest(high_read, upto) else high_read end
  where low = least(reader, other) and high = greatest(reader, other) $$;
create function cafe.write_letter(p cafe.places, q jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare o bigint := cafe.whole(q -> 'to'); w jsonb; c bigint; m cafe.messages; l jsonb;
begin
  if o is null or not cafe.may_write(p.user_id, o) then return cafe.no('You can only write to people you have talked with here, and who still want to hear from you.'); end if;
  w := cafe.words(p, q -> 'text'); if not w ? 'text' then return w; end if;
  insert into cafe.conversations (low, high) values (least(p.user_id, o), greatest(p.user_id, o)) on conflict do nothing;
  select id into c from cafe.conversations where low = least(p.user_id, o) and high = greatest(p.user_id, o);
  insert into cafe.messages (conversation_id, sender_id, body) values (c, p.user_id, w ->> 'text') returning * into m;
  perform cafe.read_up_to(p.user_id, o, m.id);
  l := jsonb_build_object('id', m.id, 'text', m.body, 'at', cafe.ms(m.created_at), 'mine', false);
  -- the words themselves are fetched by the reader, so that letters are kept in one place only
  perform cafe.tell(array[o], 'letter', jsonb_build_array(jsonb_build_object('from', p.user_id, 'name', cafe.name_of(p.user_id))));
  return jsonb_build_object('letter', l || '{"mine": true}');
end $$;
-- only ever looks up a conversation the reader belongs to: the pair is the key
create function cafe.letters(u bigint, o bigint) returns jsonb language plpgsql set search_path = '' as $$
declare c bigint; list jsonb;
begin
  select id into c from cafe.conversations where low = least(u, o) and high = greatest(u, o);
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'mine', m.sender_id = u, 'text', m.body, 'at', cafe.ms(m.created_at)) order by m.id), '[]') into list from (select * from cafe.messages where conversation_id = c order by id desc limit 60) m;
  if c is not null then perform cafe.read_up_to(u, o, coalesce((select max(id) from cafe.messages where conversation_id = c), 0)); end if;
  return jsonb_build_object('letters', list);
end $$;
create function cafe.threads(u bigint) returns jsonb language sql stable set search_path = '' as $$
  with t as (
    select o.id, m.body as last, cafe.ms(m.created_at) as at, cafe.may_write(u, o.id) as open,
      (select count(*) from cafe.messages n where n.conversation_id = c.id and n.sender_id <> u and n.id > case when c.low = u then c.low_read else c.high_read end) as unread, m.id as sort
    from cafe.conversations c join cafe.users o on o.id = case when c.low = u then c.high else c.low end
    join lateral (select * from cafe.messages where conversation_id = c.id order by id desc limit 1) m on true
    where c.low = u or c.high = u order by m.id desc limit 50),
  k as (select o.id, '' as last, cafe.ms(a.since) as at, true as open, 0::bigint as unread, null::bigint as sort from cafe.acquaintances a join cafe.users o on o.id = case when a.low = u then a.high else a.low end
    where (a.low = u or a.high = u) and o.id not in (select id from t) and not cafe.apart(u, o.id) order by a.since desc limit 100)
  select jsonb_build_object('threads', coalesce(jsonb_agg(jsonb_build_object('with', jsonb_build_object('id', a.id, 'name', f.name, 'username', a.username), 'last', s.last, 'at', s.at, 'unread', s.unread, 'open', s.open) order by s.sort desc nulls last, s.at desc), '[]'))
  from (select * from t union all select * from k) s join cafe.users a on a.id = s.id join cafe.profiles f on f.user_id = a.id $$;

------------------------------------------------------------------ the one way in
create function cafe.handle(what text, q jsonb, w text) returns jsonb language plpgsql set search_path = '' as $$
declare u bigint := cafe.who(); p cafe.places; o bigint; t text; r cafe.rooms; j jsonb; m cafe.messages;
begin
  if what = 'me' then return jsonb_build_object('me', cafe.own(u), 'rooms', case when u is null then '[]' else cafe.my_rooms(u) end,
    'inside', (select count(*) from cafe.places a join cafe.rooms b on b.id = a.room_id where b.kind = 'public' and a.beat > clock_timestamp() - interval '25 seconds')); end if;
  if auth.uid() is null then return cafe.no('Log in first.'); end if;
  if what = 'sign_up' then return cafe.sign_up(q); elsif what = 'log_in' then return cafe.log_in(q); end if;
  if u is null then return cafe.no('Log in first.') || '{"out": "account"}'; end if;

  -- from here on one request at a time: this is what stops two people taking one chair
  perform pg_catalog.pg_advisory_xact_lock(7219, 1);
  case what
    when 'log_out' then select * into p from cafe.places where user_id = u; if p.auth_id = auth.uid() then perform cafe.remove(u); end if; update cafe.sessions set user_id = null where auth_id = auth.uid(); return '{}';
    when 'save_me' then return cafe.save_me(u, q);
    when 'change_password', 'close_account' then return cafe.with_password(u, what, q);
    when 'open_room' then return cafe.open_room(u, q);
    when 'close_room' then
      select * into r from cafe.rooms where code = upper(q ->> 'code') and owner_id = u and kind = 'private'; if not found then return cafe.no('That is not a room of yours.'); end if;
      perform cafe.sweep(); if exists (select 1 from cafe.places where room_id = r.id) then return cafe.no('Somebody is still inside.'); end if;
      delete from cafe.rooms where id = r.id; return '{}';
    when 'blocks' then return jsonb_build_object('blocks', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'username', a.username, 'name', f.name) order by b.created_at desc), '[]') from cafe.blocks b join cafe.users a on a.id = b.blocked join cafe.profiles f on f.user_id = a.id where b.blocker = u));
    when 'block', 'report' then
      o := cafe.whole(q -> 'id'); if o is null or o = u or not exists (select 1 from cafe.users where id = o) then return cafe.no('No such person.'); end if;
      select * into p from cafe.places where user_id = u;
      if what = 'block' then
        insert into cafe.blocks (blocker, blocked) values (u, o) on conflict do nothing;
        delete from cafe.asks where (asker = u and asked = o) or (asker = o and asked = u);
        if p.talk = (select talk from cafe.places where user_id = o) then perform cafe.quit(u); end if;
        return '{}';
      end if;
      t := cafe.tidy(coalesce(q -> 'detail', '""'), 400, true); if t is null then return cafe.no('The report can be at most 400 characters.'); end if;
      if coalesce(q ->> 'reason', '') not in ('rude', 'spam', 'name', 'unsafe', 'other') then return cafe.no('Choose what is wrong.'); end if;
      if not cafe.take('report ' || u, 5, 600000) then return cafe.no('You have sent several reports. Wait a little before sending more.'); end if;
      insert into cafe.reports (reporter, reported, reason, detail, room_id) values (u, o, q ->> 'reason', t, p.room_id); return '{}';
    when 'unblock' then delete from cafe.blocks where blocker = u and blocked = cafe.whole(q -> 'id'); return '{}';
    when 'join' then return cafe.join_room(u, q, w);
    else null;
  end case;

  select * into p from cafe.places where user_id = u and auth_id = auth.uid() and win = w;
  if not found then return cafe.no('You are not in a room.') || '{"out": "room"}'; end if;
  if jsonb_typeof(q) = 'object' and q ? 'at' then
    p := cafe.step(p, q -> 'at');
    if p.talk is not null then perform cafe.earshot(p.talk); select * into p from cafe.places where user_id = u; end if;
  end if;
  case what
    when 'leave' then perform cafe.remove(u); return '{}';
    when 'beat' then
      update cafe.places set beat = clock_timestamp(), here = true where user_id = u;
      if not p.here then perform cafe.tell(cafe.others(p), 'away', jsonb_build_array(jsonb_build_object('id', u, 'here', true))); end if;
      perform cafe.sweep(); return '{}';
    when 'step' then
      -- a refused step leaves n behind what was sent: say where they really are
      if p.seat is null and p.n < cafe.whole(q #> '{at,4}') then return jsonb_build_object('put', jsonb_build_object('x', p.x, 'z', p.z, 'h', p.h)); end if;
      if p.seat is null and cafe.num(q #> '{at,3}') = 0 then perform cafe.tell(cafe.others(p), 'stood', jsonb_build_array(jsonb_build_object('id', u, 'x', p.x, 'z', p.z, 'h', p.h, 'n', p.n))); end if;
      return '{}';
    when 'sit' then return cafe.sit(p, q);
    when 'rise' then
      if p.seat is not null then
        update cafe.places set seat = null, x = stand_x, z = stand_z, stand_x = null, stand_z = null, budget = 5, moved_at = clock_timestamp() where user_id = u;
        perform cafe.tell(cafe.others(p), 'rose', jsonb_build_array(jsonb_build_object('id', u, 'x', p.stand_x, 'z', p.stand_z)));
      end if; return '{}';
    when 'gesture' then
      t := q #>> '{}'; if t in ('wave', 'nod', 'laugh', 'clap', 'shrug', 'cheer') and cafe.take('sign ' || u, 4, 1500) then perform cafe.tell(cafe.others(p), 'gestured', jsonb_build_array(jsonb_build_object('id', u, 'g', t))); end if; return '{}';
    when 'mood' then
      if cafe.take('mood ' || u, 6, 2000) then
        update cafe.rooms set light = case when q ->> 'time' in ('morning', 'dusk', 'night') then q ->> 'time' else light end, raining = case jsonb_typeof(q -> 'raining') when 'boolean' then (q -> 'raining')::boolean else raining end,
          music = case jsonb_typeof(q -> 'music') when 'boolean' then (q -> 'music')::boolean else music end where id = p.room_id returning * into r;
        perform cafe.tell(cafe.others(p), 'mood', jsonb_build_array(jsonb_build_object('time', r.light, 'raining', r.raining, 'music', r.music)));
      end if; return '{}';
    when 'presence' then return cafe.save_me(u, jsonb_build_object('presence', q #>> '{}'));
    when 'say' then
      j := cafe.words(p, q -> 'text'); if not j ? 'text' then return j; end if;
      insert into cafe.messages (room_id, sender_id, body) values (p.room_id, u, j ->> 'text') returning * into m;
      perform cafe.tell((select array_agg(user_id) from cafe.places where room_id = p.room_id and not cafe.apart(user_id, u)), 'said', jsonb_build_array(jsonb_build_object('id', m.id, 'from', u, 'name', cafe.name_of(u), 'text', m.body, 'at', cafe.ms(m.created_at))));
      return '{}';
    when 'talk' then
      if p.talk is null then return cafe.no('You are not in a conversation.'); end if;
      j := cafe.words(p, q -> 'text'); if not j ? 'text' then return j; end if;
      perform cafe.tell(cafe.talk_members(p.talk), 'heard', jsonb_build_array(jsonb_build_object('id', cafe.ms(clock_timestamp()) * 100 + floor(random() * 100)::int, 'from', u, 'name', cafe.name_of(u), 'text', j ->> 'text', 'at', cafe.ms(clock_timestamp()))));
      return '{}';
    when 'hush' then perform cafe.quit(u); return '{}';
    when 'card' then return cafe.card(p, q);
    when 'ask' then return cafe.ask_to_talk(p, q);
    when 'answer' then return cafe.answer(p, q);
    when 'threads' then return cafe.threads(u);
    when 'letters' then return cafe.letters(u, cafe.whole(q -> 'with'));
    when 'write' then return cafe.write_letter(p, q);
    else return cafe.no('There is nothing here.');
  end case;
end $$;
create function public.cafe(what text, q jsonb default '{}', win text default '') returns jsonb language sql volatile security definer set search_path = '' as $$ select '{"ok": true}'::jsonb || cafe.handle(what, coalesce(q, 'null'), coalesce(win, '')) $$;

------------------------------------------------------------------ who may listen, and who may walk
create function cafe.may_hear(topic text) returns boolean language sql stable security definer set search_path = '' as $$
  select case when topic like 'desk:%' then topic like 'desk:' || auth.uid()::text || ':%'
    when topic like 'walk:%' then exists (select 1 from cafe.places a join cafe.places me on me.room_id = a.room_id where 'walk:' || a.pass::text = topic and me.auth_id = auth.uid()) else false end $$;
create function cafe.may_walk(topic text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from cafe.places where auth_id = auth.uid() and topic = 'walk:' || pass::text) $$;
create policy "cafe: hear your own news and the steps of people in your room" on realtime.messages for select to authenticated using (realtime.messages.extension = 'broadcast' and cafe.may_hear((select realtime.topic())));
create policy "cafe: only you can move yourself" on realtime.messages for insert to authenticated with check (realtime.messages.extension = 'broadcast' and cafe.may_walk((select realtime.topic())));

revoke all on schema cafe from public;
revoke all on all tables in schema cafe from public, anon, authenticated;
revoke execute on all functions in schema cafe from public, anon, authenticated;
grant usage on schema cafe to authenticated;
grant execute on function cafe.may_hear(text), cafe.may_walk(text) to authenticated;
revoke execute on function public.cafe(text, jsonb, text) from public;
grant execute on function public.cafe(text, jsonb, text) to anon, authenticated;
