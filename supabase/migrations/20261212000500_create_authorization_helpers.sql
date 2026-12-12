-- ALM ERP production preparation
-- Authorization helper functions only. This migration does not replace any
-- existing RLS policies, seed permission grants, or alter existing app_users roles.
-- Apply only after migrations 001 and 002 have been reviewed/applied in a test DB.

begin;

create or replace function public.is_active_alm_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.app_users au
    where au.user_id = (select auth.uid())
      and au.is_active is true
  );
$function$;

create or replace function public.has_role(p_role_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.app_users au
    where au.user_id = (select auth.uid())
      and au.is_active is true
      and au.role = p_role_key
  );
$function$;

create or replace function public.has_permission(p_permission_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    case
      -- Tender permissions are always explicit user grants. Neither a broad
      -- business role nor Super Admin bypasses this allow-list check.
      when p_permission_key like 'tenders.%' then exists (
        select 1
        from public.app_users au
        join public.user_permission_grants upg
          on upg.user_id = au.user_id
        where au.user_id = (select auth.uid())
          and au.is_active is true
          and upg.permission_key = p_permission_key
          and (upg.expires_at is null or upg.expires_at > now())
      )
      else
        exists (
          select 1
          from public.app_users au
          where au.user_id = (select auth.uid())
            and au.is_active is true
            and au.role = 'super_admin'
        )
        or exists (
          select 1
          from public.app_users au
          join public.role_permissions rp
            on rp.role_key = au.role
          where au.user_id = (select auth.uid())
            and au.is_active is true
            and rp.permission_key = p_permission_key
        )
        or exists (
          select 1
          from public.app_users au
          join public.user_permission_grants upg
            on upg.user_id = au.user_id
          where au.user_id = (select auth.uid())
            and au.is_active is true
            and upg.permission_key = p_permission_key
            and (upg.expires_at is null or upg.expires_at > now())
        )
    end;
$function$;

create or replace function public.has_project_access(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.app_users au
    where au.user_id = (select auth.uid())
      and au.is_active is true
      and au.role in ('super_admin', 'full_access', 'general_manager')
  )
  or exists (
    select 1
    from public.app_users au
    join public.user_project_access upa
      on upa.user_id = au.user_id
    where au.user_id = (select auth.uid())
      and au.is_active is true
      and upa.project_id = p_project_id
      and upa.is_active is true
      and (upa.expires_at is null or upa.expires_at > now())
  );
$function$;

create or replace function public.can_access_project_permission(
  p_project_id uuid,
  p_permission_key text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select public.is_active_alm_user()
     and public.has_project_access(p_project_id)
     and public.has_permission(p_permission_key);
$function$;

create or replace function public.can_access_tender_permission(p_permission_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select public.is_active_alm_user()
     and p_permission_key in ('tenders.view', 'tenders.create')
     and public.has_permission(p_permission_key);
$function$;

-- The helpers are intended for authenticated RLS evaluation only.
revoke all on function public.is_active_alm_user() from public, anon;
revoke all on function public.has_role(text) from public, anon;
revoke all on function public.has_permission(text) from public, anon;
revoke all on function public.has_project_access(uuid) from public, anon;
revoke all on function public.can_access_project_permission(uuid, text) from public, anon;
revoke all on function public.can_access_tender_permission(text) from public, anon;

grant execute on function public.is_active_alm_user() to authenticated;
grant execute on function public.has_role(text) to authenticated;
grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.has_project_access(uuid) to authenticated;
grant execute on function public.can_access_project_permission(uuid, text) to authenticated;
grant execute on function public.can_access_tender_permission(text) to authenticated;

comment on function public.has_permission(text) is
  'Checks active-user role permissions and explicit user grants. Tender permissions are explicit-user-only and never inherited from any role, including Super Admin.';
comment on function public.has_project_access(uuid) is
  'Allows active Super Admin, full_access, or General Manager users all-project scope, or an active, unexpired explicit project assignment.';
comment on function public.can_access_tender_permission(text) is
  'Tender allow-list gate: only explicit, unexpired user grants for tenders.view or tenders.create qualify.';

commit;
