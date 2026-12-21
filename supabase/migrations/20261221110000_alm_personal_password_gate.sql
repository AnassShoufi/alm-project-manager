create schema alm_account_private;
revoke all on schema alm_account_private from public,anon;
grant usage on schema alm_account_private to authenticated;
create table public.alm_password_state(
 user_id uuid primary key references auth.users(id) on delete cascade,
 phase text not null check (phase in ('issuing','required','ready')),
 generation uuid not null default gen_random_uuid(),
 changed_at timestamptz not null default clock_timestamp()
);
alter table public.alm_password_state enable row level security;
revoke all on public.alm_password_state from anon, authenticated, public;
grant select,insert,update,delete on public.alm_password_state to service_role;
create function alm_account_private.state() returns text language sql stable security definer set search_path='' as $$
 select case when auth.uid() is null then 'blocked'
 when s.phase is null then 'ready'
 when s.phase='issuing' then 'issuing'
 when not exists(select from auth.sessions a where a.user_id=auth.uid() and a.id::text=auth.jwt()->>'session_id' and a.created_at>=s.changed_at) then 'expired'
 else s.phase end
 from (select 1) t left join public.alm_password_state s on s.user_id=auth.uid()
$$;
create function public.alm_login_state() returns text language sql stable security invoker set search_path='' as $$select alm_account_private.state()$$;
revoke all on function alm_account_private.state(), public.alm_login_state() from public,anon;
grant execute on function alm_account_private.state(), public.alm_login_state() to authenticated;
do $block$
declare t record;
begin
 for t in select schemaname,tablename from pg_tables where (schemaname='public' and tablename<>'alm_password_state') or (schemaname='storage' and tablename='objects') loop
 execute format('create policy alm_require_personal_password on %I.%I as restrictive for all to authenticated using ((select public.alm_login_state()) = ''ready'') with check ((select public.alm_login_state()) = ''ready'')',t.schemaname,t.tablename);
 end loop;
end $block$;
create or replace function public.alm_has_role(p_role text) returns boolean language sql stable security definer set search_path='' as $$
 select alm_account_private.state()='ready' and exists(select from public.app_users au where au.user_id=(select auth.uid()) and au.is_active is true and au.role=p_role)
$$;
create function public.alm_begin_issue(target uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare g uuid;
begin
 insert into public.alm_password_state(user_id,phase) values(target,'issuing')
 on conflict(user_id) do update set phase='issuing',generation=gen_random_uuid(),changed_at=clock_timestamp()
 where alm_password_state.phase<>'issuing' or alm_password_state.changed_at<now()-interval '2 minutes'
 returning generation into g;
 if g is null then raise exception 'A reset is already running';end if;
 return g;
end $$;
create function public.alm_complete_password(target uuid, gen uuid, previous text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.alm_password_state set phase=case when previous='issuing' then 'required' else 'ready' end,changed_at=clock_timestamp(),generation=gen_random_uuid()
 where user_id=target and generation=gen and phase=previous and previous in ('issuing','required');
 return found;
end $$;
revoke all on function public.alm_begin_issue(uuid),public.alm_complete_password(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.alm_begin_issue(uuid),public.alm_complete_password(uuid,uuid,text) to service_role;
notify pgrst,'reload schema';
