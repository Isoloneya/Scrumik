alter table public.rounds add column finalized_at timestamptz,
 add constraint finalized_after_reveal check (
   (final_estimate is null and finalized_at is null) or
   (status='revealed' and final_estimate is not null and finalized_at is not null)
 );

create function scrumik_private.finalize_round(round_id uuid, estimate text)
returns void language plpgsql security definer set search_path='' as $$
declare
  target public.rooms;
begin
  -- Serialize against start_round, including requests from a second host tab.
  select t.* into target from public.rooms t
    join public.rounds r on r.room_id=t.id
    where r.id=$1 and t.owner_id=auth.uid() for update of t;
  if not found then raise exception 'HOST_ONLY'; end if;
  if estimate is null or estimate='?' or not (estimate=any(target.deck))
    then raise exception 'BAD_CARD'; end if;
  update public.rounds set final_estimate=estimate, finalized_at=clock_timestamp()
    where id=$1 and status='revealed' and final_estimate is null
      and id=(select r.id from public.rounds r where r.room_id=target.id
              order by r.created_at desc limit 1);
  if not found then raise exception 'CANNOT_FINALIZE'; end if;
  update public.rooms set revision=revision+1 where id=target.id;
end $$;

create function public.finalize_round(round_id uuid, estimate text)
returns void language sql security invoker set search_path='' as $$
  select scrumik_private.finalize_round($1,$2)
$$;

-- RLS restricts both the room and its history to members.
create function public.room_history(code text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',t.id,'name',t.name,'entries',coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',r.id,'title',r.title,'ticket_url',r.ticket_url,
     'final_estimate',r.final_estimate,'finalized_at',r.finalized_at
   ) order by r.finalized_at desc, r.id)
   from public.rounds r where r.room_id=t.id and r.status='revealed'
     and r.final_estimate is not null
 ),'[]'::jsonb))
 from public.rooms t where t.code=$1
$$;

revoke all on function scrumik_private.finalize_round, public.finalize_round, public.room_history from public, anon;
grant execute on function scrumik_private.finalize_round, public.finalize_round, public.room_history to authenticated;
