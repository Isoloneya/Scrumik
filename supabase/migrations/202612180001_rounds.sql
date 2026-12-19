create schema scrumik_private;
create table public.rooms (
 id uuid primary key default gen_random_uuid(),
 code text unique not null check(code ~ '^[A-Z0-9]{6}$'),
 name text not null check(length(btrim(name)) between 1 and 80),
 deck text[] not null check(cardinality(deck) between 2 and 24 and array_ndims(deck)=1),
 owner_id uuid not null references auth.users(id) on delete cascade,
 revision bigint not null default 0,
 created_at timestamptz not null default now()
);
create index rooms_owner on public.rooms(owner_id);
create table public.participants (
 room_id uuid references public.rooms on delete cascade,
 user_id uuid references auth.users on delete cascade,
 display_name text not null check(length(btrim(display_name)) between 1 and 30),
 joined_at timestamptz not null default now(),
 primary key(room_id,user_id)
);
create index participants_user on public.participants(user_id);
create table public.rounds (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.rooms on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 200),
 ticket_url text check(ticket_url ~* '^https?://[^/[:space:]?#]+[^[:space:]]*$'),
 status text not null default 'voting' check(status in ('voting','revealed')),
 final_estimate text,
 created_at timestamptz not null default clock_timestamp()
);
create unique index one_voting on public.rounds(room_id) where status='voting';
create index latest_round on public.rounds(room_id,created_at desc);
create table public.votes (
 round_id uuid references public.rounds on delete cascade,
 user_id uuid references auth.users on delete cascade,
 value text not null,
 primary key(round_id,user_id)
);
create index votes_user on public.votes(user_id);
create table scrumik_private.attempts (
 user_id uuid primary key references auth.users on delete cascade,
 since timestamptz not null, attempts int not null
);
alter table scrumik_private.attempts enable row level security;
alter table public.rooms enable row level security;
alter table public.participants enable row level security;
alter table public.rounds enable row level security;
alter table public.votes enable row level security;
revoke all on public.rooms,public.participants,public.rounds,public.votes from public,anon,authenticated;
grant select on public.rooms,public.participants,public.rounds,public.votes to authenticated;

create function scrumik_private.member(r uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.participants where room_id=r and user_id=auth.uid())
$$;
revoke all on function scrumik_private.member from public,anon;
grant usage on schema scrumik_private to authenticated;
grant execute on function scrumik_private.member to authenticated;
create policy members on public.rooms for select to authenticated using(scrumik_private.member(id));
create policy members on public.participants for select to authenticated using(scrumik_private.member(room_id));
create policy members on public.rounds for select to authenticated using(scrumik_private.member(room_id));
-- The rounds policy also checks membership for both branches.
create policy visible on public.votes for select to authenticated using(
 exists(select from public.rounds r where r.id=round_id and (r.status='revealed' or user_id=(select auth.uid())))
);

create function public.create_room(name text, deck text[], display_name text default 'Ведучий') returns text
language plpgsql security definer set search_path='' as $$
declare r public.rooms;
begin
 if auth.uid() is null then raise exception 'NO_SESSION'; end if;
 if cardinality(deck) is distinct from (select count(distinct v) from unnest(deck) v where length(btrim(v)) between 1 and 12)
 then raise exception 'BAD_DECK'; end if;
 loop
  insert into public.rooms(code,name,deck,owner_id)
  values((select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789',1+(get_byte(uuid_send(gen_random_uuid()),0)%32),1),'') from generate_series(1,6)),btrim(name),deck,auth.uid())
  on conflict(code) do nothing returning * into r;
  exit when found;
 end loop;
 insert into public.participants(room_id,user_id,display_name) values(r.id,auth.uid(),btrim(display_name));
 return r.code;
end $$;

create function public.join_room(code text, display_name text) returns text
language plpgsql security definer set search_path='' as $$
declare r public.rooms; n int;
begin
 insert into scrumik_private.attempts as a values(auth.uid(),now(),1)
 on conflict(user_id) do update set
 attempts=case when a.since<now()-interval '1 minute' then 1 else a.attempts+1 end,
 since=case when a.since<now()-interval '1 minute' then now() else a.since end
 returning attempts into n;
 if n>12 then raise exception 'RATE_LIMIT'; end if;
 select * into r from public.rooms t where t.code=upper(btrim($1));
 if not found then return null; end if;
 insert into public.participants(room_id,user_id,display_name) values(r.id,auth.uid(),btrim(display_name))
 on conflict(room_id,user_id) do update set display_name=excluded.display_name;
 update public.rooms set revision=revision+1 where id=r.id;
 return r.code;
end $$;

create function public.start_round(room_id uuid,title text,ticket_url text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare rid uuid;
begin
 update public.rooms set revision=revision+1 where id=$1 and owner_id=auth.uid();
 if not found then raise exception 'HOST_ONLY'; end if;
 insert into public.rounds(room_id,title,ticket_url) values($1,btrim(title),nullif(ticket_url,'')) returning id into rid;
 return rid;
end $$;

create function public.cast_vote(round_id uuid,value text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.rounds;
begin
 select * into r from public.rounds where id=$1 for update;
 if not found or not scrumik_private.member(r.room_id) then raise exception 'NOT_MEMBER'; end if;
 if r.status<>'voting' then raise exception 'ROUND_CLOSED'; end if;
 update public.rooms set revision=revision+1 where id=r.room_id and $2=any(deck);
 if not found then raise exception 'BAD_CARD'; end if;
 insert into public.votes values($1,auth.uid(),$2)
 on conflict on constraint votes_pkey do update set value=excluded.value;
end $$;

create function public.reveal_round(round_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare room uuid;
begin
 update public.rounds r set status='revealed' where r.id=$1 and r.status='voting'
 and exists(select from public.rooms t where t.id=r.room_id and t.owner_id=auth.uid())
 returning r.room_id into room;
 if not found then raise exception 'CANNOT_REVEAL'; end if;
 update public.rooms set revision=revision+1 where id=room;
end $$;

-- Only the caller's room and latest round are returned. Vote values stay in Postgres until reveal.
create function public.room_state(code text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',t.id,'name',t.name,'deck',t.deck,'host',t.owner_id=auth.uid(),
 'round',to_jsonb(r),'players',(
 select jsonb_agg(jsonb_build_object('name',p.display_name,'me',p.user_id=auth.uid(),
 'host',p.user_id=t.owner_id,'voted',v.user_id is not null,
 'value',case when p.user_id=auth.uid() or r.status='revealed' then v.value end) order by p.joined_at)
 from public.participants p left join public.votes v on v.round_id=r.id and v.user_id=p.user_id
 where p.room_id=t.id))
 from public.rooms t left join lateral
 (select * from public.rounds where room_id=t.id order by created_at desc limit 1) r on true
 where t.code=$1 and scrumik_private.member(t.id)
$$;

revoke all on function public.create_room,public.join_room,public.start_round,public.cast_vote,public.reveal_round,public.room_state from public,anon;
grant execute on function public.create_room,public.join_room,public.start_round,public.cast_vote,public.reveal_round,public.room_state to authenticated;
alter publication supabase_realtime add table public.rooms;
