create function public.my_rooms() returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('name',name,'code',code)
 order by created_at desc),'[]'::jsonb)
 from public.rooms where owner_id=(select auth.uid())
$$;
revoke all on function public.my_rooms from public,anon;
grant execute on function public.my_rooms to authenticated;
