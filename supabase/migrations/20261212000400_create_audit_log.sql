-- ALM ERP production preparation
-- Creates the audit storage table only. Trusted audit triggers, access policy,
-- retention and redaction rules must be reviewed before activation.

begin;

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_user_id uuid references public.app_users(user_id) on delete set null,
  action text not null,
  entity_table text not null,
  record_id text not null,
  project_id uuid references public.projects(id) on delete set null,
  before_data jsonb,
  after_data jsonb,
  request_id text,
  source text,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists audit_log_occurred_at_idx
  on public.audit_log (occurred_at desc);
create index if not exists audit_log_actor_occurred_at_idx
  on public.audit_log (actor_user_id, occurred_at desc);
create index if not exists audit_log_project_occurred_at_idx
  on public.audit_log (project_id, occurred_at desc);
create index if not exists audit_log_entity_record_idx
  on public.audit_log (entity_table, record_id);

alter table public.audit_log enable row level security;

comment on table public.audit_log is
  'Audit events written by trusted database logic. Application users must not write or alter audit rows directly.';

commit;
