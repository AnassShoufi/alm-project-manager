-- ALM ERP production preparation
-- Additive schema only. This file has NOT been applied to Supabase.
-- Confirmed identities: Anass is the sole Super Admin; the three existing
-- full_access profiles are intended for full operational/commercial ERP access.
-- Tender access remains a separate explicit user allow-list.

begin;

create table if not exists public.app_roles (
  role_key text primary key,
  role_name text not null,
  description text,
  is_system_role boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.app_permissions (
  permission_key text primary key,
  module text not null,
  action text not null,
  description text,
  created_at timestamptz not null default now(),
  constraint app_permissions_module_action_unique unique (module, action)
);

create table if not exists public.role_permissions (
  role_key text not null references public.app_roles(role_key) on delete cascade,
  permission_key text not null references public.app_permissions(permission_key) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (role_key, permission_key)
);

insert into public.app_roles (role_key, role_name, description, is_system_role)
values
  ('super_admin', 'Super Admin', 'Anass Shoufi only: all-project access and system/security administration.', true),
  ('full_access', 'Full ERP Access', 'All-project operational and commercial ERP access; no employee, role, project-access, or system/security administration. Tender access remains explicit-user-only.', true),
  ('general_manager', 'General Manager', 'All-project operational and commercial access; no system administration. Assign only if separately approved.', true),
  ('project_manager', 'Project Manager', 'Project-scoped role; permissions require explicit approval.', false),
  ('site_engineer', 'Site Engineer', 'Project-scoped role; permissions require explicit approval.', false),
  ('qs_commercial', 'QS / Commercial', 'Project-scoped commercial role; permissions require explicit approval.', false),
  ('procurement', 'Procurement', 'Project and tender permissions require explicit approval.', false),
  ('finance', 'Finance', 'Financial permissions require explicit approval.', false),
  ('read_only', 'Read Only', 'Explicitly assigned read-only access.', false)
on conflict (role_key) do update
set role_name = excluded.role_name,
    description = excluded.description,
    is_system_role = excluded.is_system_role;

alter table public.app_roles enable row level security;
alter table public.app_permissions enable row level security;
alter table public.role_permissions enable row level security;

comment on table public.app_roles is
  'Canonical role catalogue. Super Admin is reserved for Anass; full_access is broad operational/commercial access without system administration.';
comment on table public.app_permissions is
  'Canonical module/action permission catalogue. Permission keys and grants are added in a reviewed follow-up migration.';
comment on table public.role_permissions is
  'Role-to-permission mapping. Populate only from the approved role/action matrix; tender permissions are never granted by role.';

commit;
