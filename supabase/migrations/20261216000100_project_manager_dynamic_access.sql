-- ALM ERP: project-scoped Project Manager access and in-app assignment foundation.
-- Prepared on branch project-manager-access. NOT applied to the live database.
-- Existing project records and Storage objects are preserved.

begin;

-- 1) Extend the profile contract without changing existing users.
alter table public.app_users
  drop constraint if exists app_users_role_check;
alter table public.app_users
  add constraint app_users_role_check
  check (role in ('super_admin','full_access','project_manager'));

alter table public.app_users
  add column if not exists email text;

update public.app_users au
set email = lower(u.email)
from auth.users u
where u.id = au.user_id
  and (au.email is distinct from lower(u.email));

-- 2) Explicit, dynamic project assignments. No project/user IDs are hardcoded.
create table if not exists public.user_project_access (
  user_id uuid not null references public.app_users(user_id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  access_level text not null default 'project_manager',
  granted_by uuid references public.app_users(user_id) on delete set null,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  is_active boolean not null default true,
  primary key (user_id, project_id),
  constraint user_project_access_expiry_check
    check (expires_at is null or expires_at > granted_at)
);

create index if not exists user_project_access_active_lookup_idx
  on public.user_project_access(user_id, project_id)
  where is_active = true;

alter table public.user_project_access enable row level security;
grant select, insert, update, delete on public.user_project_access to authenticated;

-- 3) Authorization helpers. SECURITY DEFINER functions use an empty search_path.
create or replace function public.alm_has_role(p_role text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_users au
    where au.user_id = (select auth.uid())
      and au.is_active is true
      and au.role = p_role
  );
$$;

create or replace function public.alm_is_project_accessible(p_project_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_users au
    where au.user_id = (select auth.uid())
      and au.is_active is true
      and au.role in ('super_admin','full_access')
  )
  or exists (
    select 1
    from public.app_users au
    join public.user_project_access upa on upa.user_id = au.user_id
    where au.user_id = (select auth.uid())
      and au.is_active is true
      and au.role = 'project_manager'
      and upa.project_id = p_project_id
      and upa.is_active is true
      and (upa.expires_at is null or upa.expires_at > now())
  );
$$;

create or replace function public.alm_is_tender_user()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_users au
    where au.user_id = (select auth.uid())
      and au.is_active is true
      and au.user_id in (
        '683b4481-f0bf-4752-b3bf-a846c0d0617b'::uuid, -- Anass
        '3146d9b3-9613-4a1a-bc39-b1d50774c0c9'::uuid, -- Wael
        '02e677b3-1b2e-43a5-9393-c29ef2acbd01'::uuid  -- Karim
      )
  );
$$;

-- Supports both current projects/<UUID>/... paths and legacy <PROJECT NAME>/... paths.
-- Unknown/root-level paths remain inaccessible to Project Managers.
create or replace function public.alm_can_access_storage_object(p_name text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select
    public.alm_has_role('super_admin')
    or public.alm_has_role('full_access')
    or (
      case
        when split_part(coalesce(p_name,''), '/', 1) = 'projects'
         and split_part(coalesce(p_name,''), '/', 2) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
    or exists (
      select 1 from public.projects p
      where lower(p.name) = lower(split_part(coalesce(p_name,''), '/', 1))
        and public.alm_is_project_accessible(p.id)
    );
$$;

revoke all on function public.alm_has_role(text) from public, anon;
revoke all on function public.alm_is_project_accessible(uuid) from public, anon;
revoke all on function public.alm_is_tender_user() from public, anon;
revoke all on function public.alm_can_access_storage_object(text) from public, anon;
grant execute on function public.alm_has_role(text) to authenticated;
grant execute on function public.alm_is_project_accessible(uuid) to authenticated;
grant execute on function public.alm_is_tender_user() to authenticated;
grant execute on function public.alm_can_access_storage_object(text) to authenticated;

-- Remove anonymous execution from the two pre-existing SECURITY DEFINER helpers.
revoke all on function public.is_alm_active_user() from public, anon;
revoke all on function public.is_alm_super_admin() from public, anon;
grant execute on function public.is_alm_active_user() to authenticated;
grant execute on function public.is_alm_super_admin() to authenticated;

-- 4) Membership administration is Super Admin only; users can read their own assignments.
drop policy if exists "user_project_access_select" on public.user_project_access;
drop policy if exists "user_project_access_admin_all" on public.user_project_access;
create policy "user_project_access_select"
on public.user_project_access for select to authenticated
using (user_id = (select auth.uid()) or public.alm_has_role('super_admin'));
create policy "user_project_access_insert"
on public.user_project_access for insert to authenticated
with check (public.alm_has_role('super_admin'));
create policy "user_project_access_update"
on public.user_project_access for update to authenticated
using (public.alm_has_role('super_admin'))
with check (public.alm_has_role('super_admin'));
create policy "user_project_access_delete"
on public.user_project_access for delete to authenticated
using (public.alm_has_role('super_admin'));

-- 5) Projects: Full Access may create/update, only Super Admin may delete.
do $$
declare pol record;
begin
  for pol in select policyname from pg_policies where schemaname='public' and tablename='projects'
  loop execute format('drop policy %I on public.projects', pol.policyname); end loop;
end $$;
create policy "projects_select_scoped" on public.projects
for select to authenticated using (public.alm_is_project_accessible(id));
create policy "projects_insert_full_access" on public.projects
for insert to authenticated
with check (public.alm_has_role('super_admin') or public.alm_has_role('full_access'));
create policy "projects_update_scoped" on public.projects
for update to authenticated
using (public.alm_is_project_accessible(id))
with check (public.alm_is_project_accessible(id));
create policy "projects_delete_super_admin" on public.projects
for delete to authenticated using (public.alm_has_role('super_admin'));

-- 6) All tables with a direct project_id inherit the same project boundary.
do $$
declare t text; pol record;
begin
  foreach t in array array[
    'boq_files','boq_folders','document_folders','documents','drawing_folders',
    'drawings','equipment','manpower_records','payments',
    'project_progress_picture_links','project_todos','report_files','report_folders',
    'subcontractors','variations','weekly_reports'
  ] loop
    for pol in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', pol.policyname, t); end loop;
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.alm_is_project_accessible(project_id))',
      t || '_project_select', t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.alm_is_project_accessible(project_id))',
      t || '_project_insert', t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.alm_is_project_accessible(project_id)) with check (public.alm_is_project_accessible(project_id))',
      t || '_project_update', t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.alm_is_project_accessible(project_id))',
      t || '_project_delete', t
    );
  end loop;
end $$;

-- 7) Child tables inherit access from their parent project record.
do $$
declare t text; pol record;
begin
  foreach t in array array['subcontractor_work_items','subcontractor_progress_stages','variation_payment_stages']
  loop
    for pol in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', pol.policyname, t); end loop;
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy "subcontractor_work_items_project_scope" on public.subcontractor_work_items
for all to authenticated
using (exists (
  select 1 from public.subcontractors s
  where s.id = subcontractor_id and public.alm_is_project_accessible(s.project_id)
))
with check (exists (
  select 1 from public.subcontractors s
  where s.id = subcontractor_id and public.alm_is_project_accessible(s.project_id)
));

create policy "subcontractor_progress_stages_project_scope" on public.subcontractor_progress_stages
for all to authenticated
using (exists (
  select 1 from public.subcontractor_work_items wi
  join public.subcontractors s on s.id = wi.subcontractor_id
  where wi.id = work_item_id and public.alm_is_project_accessible(s.project_id)
))
with check (exists (
  select 1 from public.subcontractor_work_items wi
  join public.subcontractors s on s.id = wi.subcontractor_id
  where wi.id = work_item_id and public.alm_is_project_accessible(s.project_id)
));

create policy "variation_payment_stages_project_scope" on public.variation_payment_stages
for all to authenticated
using (exists (
  select 1 from public.variations v
  where v.id = variation_id and public.alm_is_project_accessible(v.project_id)
))
with check (exists (
  select 1 from public.variations v
  where v.id = variation_id and public.alm_is_project_accessible(v.project_id)
));

-- 8) Tenders stay on a separate explicit-user allow-list: Anass, Wael, Karim only.
do $$
declare t text; pol record;
begin
  foreach t in array array['tenders','tender_documents','tender_folders']
  loop
    for pol in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', pol.policyname, t); end loop;
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
create policy "tenders_explicit_user_select" on public.tenders
for select to authenticated using (public.alm_is_tender_user());
create policy "tenders_explicit_user_insert" on public.tenders
for insert to authenticated with check (public.alm_is_tender_user());
create policy "tenders_explicit_user_update" on public.tenders
for update to authenticated using (public.alm_is_tender_user()) with check (public.alm_is_tender_user());
create policy "tender_documents_explicit_user_all" on public.tender_documents
for all to authenticated
using (public.alm_is_tender_user() and exists(select 1 from public.tenders t where t.id=tender_id))
with check (public.alm_is_tender_user() and exists(select 1 from public.tenders t where t.id=tender_id));
create policy "tender_folders_explicit_user_all" on public.tender_folders
for all to authenticated
using (public.alm_is_tender_user() and exists(select 1 from public.tenders t where t.id=tender_id))
with check (public.alm_is_tender_user() and exists(select 1 from public.tenders t where t.id=tender_id));

-- 9) Company-wide management records have no project_id. Keep them out of PM scope.
do $$
declare t text; pol record;
begin
  foreach t in array array['management_instructions','management_instruction_recipients','management_meetings','management_tasks']
  loop
    for pol in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', pol.policyname, t); end loop;
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.alm_has_role(''super_admin'') or public.alm_has_role(''full_access'')) with check (public.alm_has_role(''super_admin'') or public.alm_has_role(''full_access''))',
      t || '_central_admin_only', t
    );
  end loop;
end $$;

-- 10) Storage: project managers may access both UUID-based and legacy project-name paths,
-- but not root-level company files. Existing object names and bytes are untouched.
do $$
declare pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname='storage' and tablename='objects'
      and (
        coalesce(qual,'') ilike '%alm-files%'
        or coalesce(with_check,'') ilike '%alm-files%'
      )
  loop
    execute format('drop policy %I on storage.objects', pol.policyname);
  end loop;
end $$;

create policy "alm_files_project_scoped_select"
on storage.objects for select to authenticated
using (bucket_id='alm-files' and public.alm_can_access_storage_object(name));
create policy "alm_files_project_scoped_insert"
on storage.objects for insert to authenticated
with check (bucket_id='alm-files' and public.alm_can_access_storage_object(name));
create policy "alm_files_project_scoped_update"
on storage.objects for update to authenticated
using (bucket_id='alm-files' and public.alm_can_access_storage_object(name))
with check (bucket_id='alm-files' and public.alm_can_access_storage_object(name));
create policy "alm_files_project_scoped_delete"
on storage.objects for delete to authenticated
using (bucket_id='alm-files' and public.alm_can_access_storage_object(name));

comment on table public.user_project_access is
  'Dynamic project assignment. Only Super Admin manages assignments; project managers access only active, unexpired assigned projects.';
comment on function public.alm_is_project_accessible(uuid) is
  'RLS gate: Super Admin and Full Access can access all projects; Project Managers only active, unexpired assigned projects.';
comment on function public.alm_can_access_storage_object(text) is
  'Storage gate supporting projects/<uuid>/... and legacy <project name>/... paths without moving existing files.';

commit;

        then public.alm_is_project_accessible(split_part(p_name, '/', 2)::uuid)
        else false
      end
    )
    or exists (
      select 1 from public.projects p
      where lower(p.name) = lower(split_part(coalesce(p_name,''), '/', 1))
        and public.alm_is_project_accessible(p.id)
    );
$$;

revoke all on function public.alm_has_role(text) from public, anon;
revoke all on function public.alm_is_project_accessible(uuid) from public, anon;
revoke all on function public.alm_is_tender_user() from public, anon;
revoke all on function public.alm_can_access_storage_object(text) from public, anon;
grant execute on function public.alm_has_role(text) to authenticated;
grant execute on function public.alm_is_project_accessible(uuid) to authenticated;
grant execute on function public.alm_is_tender_user() to authenticated;
grant execute on function public.alm_can_access_storage_object(text) to authenticated;

-- Remove anonymous execution from the two pre-existing SECURITY DEFINER helpers.
revoke all on function public.is_alm_active_user() from public, anon;
revoke all on function public.is_alm_super_admin() from public, anon;
grant execute on function public.is_alm_active_user() to authenticated;
grant execute on function public.is_alm_super_admin() to authenticated;

-- 4) Membership administration is Super Admin only; users can read their own assignments.
drop policy if exists "user_project_access_select" on public.user_project_access;
drop policy if exists "user_project_access_admin_all" on public.user_project_access;
create policy "user_project_access_select"
on public.user_project_access for select to authenticated
using (user_id = (select auth.uid()) or public.alm_has_role('super_admin'));
create policy "user_project_access_insert"
on public.user_project_access for insert to authenticated
with check (public.alm_has_role('super_admin'));
create policy "user_project_access_update"
on public.user_project_access for update to authenticated
using (public.alm_has_role('super_admin'))
with check (public.alm_has_role('super_admin'));
create policy "user_project_access_delete"
on public.user_project_access for delete to authenticated
using (public.alm_has_role('super_admin'));

-- 5) Projects: Full Access may create/update, only Super Admin may delete.
do $$
declare pol record;
begin
  for pol in select policyname from pg_policies where schemaname='public' and tablename='projects'
  loop execute format('drop policy %I on public.projects', pol.policyname); end loop;
end $$;
create policy "projects_select_scoped" on public.projects
for select to authenticated using (public.alm_is_project_accessible(id));
create policy "projects_insert_full_access" on public.projects
for insert to authenticated
with check (public.alm_has_role('super_admin') or public.alm_has_role('full_access'));
create policy "projects_update_scoped" on public.projects
for update to authenticated
using (public.alm_is_project_accessible(id))
with check (public.alm_is_project_accessible(id));
create policy "projects_delete_super_admin" on public.projects
for delete to authenticated using (public.alm_has_role('super_admin'));

-- 6) All tables with a direct project_id inherit the same project boundary.
do $$
declare t text; pol record;
begin
  foreach t in array array[
    'boq_files','boq_folders','document_folders','documents','drawing_folders',
    'drawings','equipment','manpower_records','payments',
    'project_progress_picture_links','project_todos','report_files','report_folders',
    'subcontractors','variations','weekly_reports'
  ] loop
    for pol in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', pol.policyname, t); end loop;
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.alm_is_project_accessible(project_id))',
      t || '_project_select', t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.alm_is_project_accessible(project_id))',
      t || '_project_insert', t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.alm_is_project_accessible(project_id)) with check (public.alm_is_project_accessible(project_id))',
      t || '_project_update', t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (public.alm_is_project_accessible(project_id))',
      t || '_project_delete', t
    );
  end loop;
end $$;

-- 7) Child tables inherit access from their parent project record.
do $$
declare t text; pol record;
begin
  foreach t in array array['subcontractor_work_items','subcontractor_progress_stages','variation_payment_stages']
  loop
    for pol in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', pol.policyname, t); end loop;
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy "subcontractor_work_items_project_scope" on public.subcontractor_work_items
for all to authenticated
using (exists (
  select 1 from public.subcontractors s
  where s.id = subcontractor_id and public.alm_is_project_accessible(s.project_id)
))
with check (exists (
  select 1 from public.subcontractors s
  where s.id = subcontractor_id and public.alm_is_project_accessible(s.project_id)
));

create policy "subcontractor_progress_stages_project_scope" on public.subcontractor_progress_stages
for all to authenticated
using (exists (
  select 1 from public.subcontractor_work_items wi
  join public.subcontractors s on s.id = wi.subcontractor_id
  where wi.id = work_item_id and public.alm_is_project_accessible(s.project_id)
))
with check (exists (
  select 1 from public.subcontractor_work_items wi
  join public.subcontractors s on s.id = wi.subcontractor_id
  where wi.id = work_item_id and public.alm_is_project_accessible(s.project_id)
));

create policy "variation_payment_stages_project_scope" on public.variation_payment_stages
for all to authenticated
using (exists (
  select 1 from public.variations v
  where v.id = variation_id and public.alm_is_project_accessible(v.project_id)
))
with check (exists (
  select 1 from public.variations v
  where v.id = variation_id and public.alm_is_project_accessible(v.project_id)
));

-- 8) Tenders stay on a separate explicit-user allow-list: Anass, Wael, Karim only.
do $$
declare t text; pol record;
begin
  foreach t in array array['tenders','tender_documents','tender_folders']
  loop
    for pol in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', pol.policyname, t); end loop;
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
create policy "tenders_explicit_user_select" on public.tenders
for select to authenticated using (public.alm_is_tender_user());
create policy "tenders_explicit_user_insert" on public.tenders
for insert to authenticated with check (public.alm_is_tender_user());
create policy "tenders_explicit_user_update" on public.tenders
for update to authenticated using (public.alm_is_tender_user()) with check (public.alm_is_tender_user());
create policy "tender_documents_explicit_user_all" on public.tender_documents
for all to authenticated
using (public.alm_is_tender_user() and exists(select 1 from public.tenders t where t.id=tender_id))
with check (public.alm_is_tender_user() and exists(select 1 from public.tenders t where t.id=tender_id));
create policy "tender_folders_explicit_user_all" on public.tender_folders
for all to authenticated
using (public.alm_is_tender_user() and exists(select 1 from public.tenders t where t.id=tender_id))
with check (public.alm_is_tender_user() and exists(select 1 from public.tenders t where t.id=tender_id));

-- 9) Company-wide management records have no project_id. Keep them out of PM scope.
do $$
declare t text; pol record;
begin
  foreach t in array array['management_instructions','management_instruction_recipients','management_meetings','management_tasks']
  loop
    for pol in select policyname from pg_policies where schemaname='public' and tablename=t
    loop execute format('drop policy %I on public.%I', pol.policyname, t); end loop;
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.alm_has_role(''super_admin'') or public.alm_has_role(''full_access'')) with check (public.alm_has_role(''super_admin'') or public.alm_has_role(''full_access''))',
      t || '_central_admin_only', t
    );
  end loop;
end $$;

-- 10) Storage: project managers may access both UUID-based and legacy project-name paths,
-- but not root-level company files. Existing object names and bytes are untouched.
do $$
declare pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname='storage' and tablename='objects'
      and coalesce(qual,'') ilike '%alm-files%'
       or schemaname='storage' and tablename='objects'
      and coalesce(with_check,'') ilike '%alm-files%'
  loop
    execute format('drop policy %I on storage.objects', pol.policyname);
  end loop;
end $$;

create policy "alm_files_project_scoped_select"
on storage.objects for select to authenticated
using (bucket_id='alm-files' and public.alm_can_access_storage_object(name));
create policy "alm_files_project_scoped_insert"
on storage.objects for insert to authenticated
with check (bucket_id='alm-files' and public.alm_can_access_storage_object(name));
create policy "alm_files_project_scoped_update"
on storage.objects for update to authenticated
using (bucket_id='alm-files' and public.alm_can_access_storage_object(name))
with check (bucket_id='alm-files' and public.alm_can_access_storage_object(name));
create policy "alm_files_project_scoped_delete"
on storage.objects for delete to authenticated
using (bucket_id='alm-files' and public.alm_can_access_storage_object(name));

comment on table public.user_project_access is
  'Dynamic project assignment. Only Super Admin manages assignments; project managers access only active, unexpired assigned projects.';
comment on function public.alm_is_project_accessible(uuid) is
  'RLS gate: Super Admin and Full Access can access all projects; Project Managers only active, unexpired assigned projects.';
comment on function public.alm_can_access_storage_object(text) is
  'Storage gate supporting projects/<uuid>/... and legacy <project name>/... paths without moving existing files.';

commit;
