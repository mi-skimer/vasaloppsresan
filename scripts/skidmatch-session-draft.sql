-- Review only. JWT alone can remain valid after sign-out.
begin;
create function public.skidmatch_active_session() returns boolean
language sql stable security definer set search_path='' as $$
 select public.vasalopp_has_access() is true and exists(
 select from auth.sessions s where s.user_id=auth.uid()
 and s.id::text=auth.jwt()->>'session_id'
 and (s.not_after is null or s.not_after>now()))
$$;
revoke all on function public.skidmatch_active_session() from public,anon;
grant execute on function public.skidmatch_active_session() to authenticated;
commit;
