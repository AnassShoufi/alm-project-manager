-- ALM ERP production preparation
-- Additive schema only. No users or tender UUIDs are seeded.
-- Auth identities must be verified before production grants are inserted.

begin;

create table if not exists public.user_project_access (
  user_id uuid not null references public.app_users(user_id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  access_level text,
  granted_by uuid references public.app_users(user_id) on delete set null,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  is_active boolean not null default true,
  primary key (user_id, project_id),
  constraint user_project_access_expiry_check
    check (expires_at is null or expires_at > granted_at)
);

create table if not exists public.user_permission_grants (
  user_id uuid not null references public.app_users(user_id) on delete cascade,
  permission_key text not null references public.app_permissions(permission_key) on delete cascade,
  granted_by uuid references public.app_users(user_id) on delete set null,
  reason text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, permission_key)
);

create index if not exists user_project_access_active_lookup_idx
  on public.user_project_access (user_id, project_id)
  where is_active = true;

create index if not exists user_permission_grants_lookup_idx
  on public.user_permission_grants (user_id, permission_key);

alter table public.user_project_access enable row level security;
alter table public.user_permission_grants enable row level security;

comment on table public.user_project_access is
  'Explicit project membership. Access is effective only when the employee is active and the grant has not expired.';
comment on table public.user_permission_grants is
  'Narrow user-specific permission grants, including the approved tender allow-list. Populate only with verified Auth UUIDs.';

commit;
