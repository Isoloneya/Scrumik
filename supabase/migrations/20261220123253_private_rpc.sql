-- Expose only invoker wrappers. Privileged functions retain their membership checks.
revoke all on scrumik_private.attempts from public, anon, authenticated;
create policy internal_only on scrumik_private.attempts for all to authenticated
 using (false) with check (false);

alter function public.create_room set schema scrumik_private;
create function public.create_room(name text, deck text[], display_name text default 'Ведучий') returns text
language sql security invoker set search_path='' as $$
 select scrumik_private.create_room($1,$2,$3)
$$;
revoke all on function public.create_room from public, anon;
grant execute on function public.create_room to authenticated;

alter function public.join_room set schema scrumik_private;
create function public.join_room(code text, display_name text) returns text
language sql security invoker set search_path='' as $$
 select scrumik_private.join_room($1,$2)
$$;
revoke all on function public.join_room from public, anon;
grant execute on function public.join_room to authenticated;

alter function public.start_round set schema scrumik_private;
create function public.start_round(room_id uuid, title text, ticket_url text default null) returns uuid
language sql security invoker set search_path='' as $$
 select scrumik_private.start_round($1,$2,$3)
$$;
revoke all on function public.start_round from public, anon;
grant execute on function public.start_round to authenticated;

alter function public.cast_vote set schema scrumik_private;
create function public.cast_vote(round_id uuid, value text) returns void
language sql security invoker set search_path='' as $$
 select scrumik_private.cast_vote($1,$2)
$$;
revoke all on function public.cast_vote from public, anon;
grant execute on function public.cast_vote to authenticated;

alter function public.reveal_round set schema scrumik_private;
create function public.reveal_round(round_id uuid) returns void
language sql security invoker set search_path='' as $$
 select scrumik_private.reveal_round($1)
$$;
revoke all on function public.reveal_round from public, anon;
grant execute on function public.reveal_round to authenticated;

alter function public.room_state set schema scrumik_private;
create function public.room_state(code text) returns jsonb
language sql stable security invoker set search_path='' as $$
 select scrumik_private.room_state($1)
$$;
revoke all on function public.room_state from public, anon;
grant execute on function public.room_state to authenticated;
