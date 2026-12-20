alter table public.rooms add column masked boolean not null default false;
alter table public.participants
 add column seen_at timestamptz,
 add column web_at timestamptz,
 add column seat integer;

with seats as (
 select room_id,user_id,row_number() over(partition by room_id order by joined_at,user_id) n
 from public.participants
)
update public.participants p set seat=s.n from seats s
where p.room_id=s.room_id and p.user_id=s.user_id;
alter table public.participants alter column seat set not null,
 add unique(room_id,seat);

-- Serialize allocation within the room. A repeat join keeps the same seat.
create function scrumik_private.assign_seat() returns trigger
language plpgsql set search_path='' as $$
declare hide boolean;
begin
 select masked into hide from public.rooms where id=new.room_id for update;
 if tg_op='INSERT' then
   select coalesce(max(seat) filter(where user_id=new.user_id),max(seat)+1,1)
     into new.seat from public.participants where room_id=new.room_id;
 end if;
 if hide then new.display_name:='Учасник '||new.seat; end if;
 return new;
end $$;
create trigger assign_seat before insert or update of display_name on public.participants
 for each row execute function scrumik_private.assign_seat();

create function scrumik_private.create_masked_room(name text, deck text[]) returns text
language plpgsql security definer set search_path='' as $$
declare result text;
begin
 result:=public.create_room(name,deck,'Учасник 1');
 update public.rooms set masked=true where code=result and owner_id=auth.uid();
 return result;
end $$;
create function public.create_masked_room(name text,deck text[]) returns text
language sql security invoker set search_path='' as $$
 select scrumik_private.create_masked_room($1,$2)
$$;

create or replace function public.room_state(code text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',t.id,'name',t.name,'deck',t.deck,'host',t.owner_id=auth.uid(),
 'masked',t.masked,'round',to_jsonb(r),'players',(
 select jsonb_agg(jsonb_build_object('name',p.display_name,'me',p.user_id=auth.uid(),
 'seat',p.seat,'online',coalesce(p.seen_at>now()-interval '35 seconds',false),
 'can_host',coalesce(p.web_at>now()-interval '35 seconds',false),
 'host',p.user_id=t.owner_id,'voted',v.user_id is not null,
 'value',case when p.user_id=auth.uid() or r.status='revealed' then v.value end) order by p.seat)
 from public.participants p left join public.votes v on v.round_id=r.id and v.user_id=p.user_id
 where p.room_id=t.id))
 from public.rooms t left join lateral
 (select * from public.rounds where room_id=t.id order by created_at desc limit 1) r on true
 where t.code=$1 and scrumik_private.member(t.id)
$$;

-- Only a new connection bumps the room revision, avoiding a Realtime feedback loop.
create function scrumik_private.sync_room(code text, web boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p public.participants;
begin
 select a.* into p from public.participants a join public.rooms t on t.id=a.room_id
 where t.code=$1 and a.user_id=auth.uid();
 if not found then return null; end if;
 if p.seen_at is null or p.seen_at<now()-interval '6 seconds'
    or (web and (p.web_at is null or p.web_at<now()-interval '6 seconds')) then
   if p.seen_at is null or p.seen_at<=now()-interval '35 seconds'
      or (web and (p.web_at is null or p.web_at<=now()-interval '35 seconds')) then
     update public.rooms set revision=revision+1 where id=p.room_id;
   end if;
   update public.participants set seen_at=now(),web_at=case when web then now() else web_at end
   where room_id=p.room_id and user_id=auth.uid();
 end if;
 return public.room_state($1);
end $$;
create function public.sync_room(code text, web boolean) returns jsonb
language sql security invoker set search_path='' as $$ select scrumik_private.sync_room($1,$2) $$;

create function public.list_rounds(room_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'status',r.status,
 'final_estimate',r.final_estimate,'created_at',r.created_at) order by r.created_at desc),'[]'::jsonb)
 from public.rounds r join public.rooms t on t.id=r.room_id
 where t.id=$1 and t.owner_id=(select auth.uid())
$$;

create function scrumik_private.manage_room(room_id uuid,action text,seat integer,round_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare successor uuid;
begin
 perform 1 from public.rooms where id=$1 and owner_id=auth.uid() for update;
 if not found then raise exception 'HOST_ONLY'; end if;
 case action
 when 'transfer' then
  select p.user_id into successor from public.participants p where p.room_id=$1
    and p.seat=$3 and p.user_id<>auth.uid() and p.web_at>now()-interval '35 seconds';
  if not found then raise exception 'HOST_UNAVAILABLE'; end if;
  update public.rooms set owner_id=successor,revision=revision+1 where id=$1;
 when 'delete_round' then
  delete from public.rounds r where r.id=$4 and r.room_id=$1;
  if not found then raise exception 'NO_ROUND'; end if;
  update public.rooms set revision=revision+1 where id=$1;
 when 'delete_room' then
  delete from public.rooms where id=$1;
 else raise exception 'UNKNOWN_ACTION';
 end case;
end $$;
create function public.manage_room(room_id uuid,action text,seat integer default null,round_id uuid default null)
returns void language sql security invoker set search_path='' as $$
 select scrumik_private.manage_room($1,$2,$3,$4)
$$;

-- Room first, then round, as in management and finalization.
create or replace function public.reveal_round(round_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 update public.rooms t set revision=revision+1 where t.owner_id=auth.uid()
 and t.id=(select r.room_id from public.rounds r where r.id=$1);
 if not found then raise exception 'CANNOT_REVEAL'; end if;
 update public.rounds set status='revealed' where id=$1 and status='voting';
 if not found then raise exception 'CANNOT_REVEAL'; end if;
end $$;

create or replace function public.cast_vote(round_id uuid,value text) returns void
language plpgsql security definer set search_path='' as $$
declare target public.rooms;
begin
 select t.* into target from public.rooms t join public.rounds r on r.room_id=t.id
 where r.id=$1 and scrumik_private.member(t.id) for update of t;
 if not found then raise exception 'NOT_MEMBER'; end if;
 perform 1 from public.rounds r where r.id=$1 and r.status='voting' for update;
 if not found then raise exception 'ROUND_CLOSED'; end if;
 if $2 is null or not ($2=any(target.deck)) then raise exception 'BAD_CARD'; end if;
 insert into public.votes values($1,auth.uid(),$2)
 on conflict on constraint votes_pkey do update set value=excluded.value;
 update public.rooms set revision=revision+1 where id=target.id;
end $$;

revoke all on function scrumik_private.assign_seat, scrumik_private.sync_room, scrumik_private.create_masked_room,
 scrumik_private.manage_room, public.create_masked_room,public.sync_room,public.manage_room,public.list_rounds from public,anon;
grant execute on function scrumik_private.sync_room, scrumik_private.create_masked_room,
 scrumik_private.manage_room, public.create_masked_room,public.sync_room,public.manage_room,public.list_rounds to authenticated;
