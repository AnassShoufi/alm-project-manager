-- ALM ERP production preparation
-- Additive identity normalization. Legacy display-name columns are retained.
-- No automatic backfill is performed: ambiguous names must be resolved manually.

begin;

alter table public.management_tasks
  add column if not exists assigned_to_user_id uuid
  references public.app_users(user_id) on delete set null;

alter table public.management_instructions
  add column if not exists sender_user_id uuid
  references public.app_users(user_id) on delete set null;

alter table public.management_instruction_recipients
  add column if not exists recipient_user_id uuid
  references public.app_users(user_id) on delete set null;

create table if not exists public.management_meeting_participants (
  meeting_id uuid not null references public.management_meetings(id) on delete cascade,
  user_id uuid not null references public.app_users(user_id) on delete cascade,
  participant_role text,
  attendance_status text,
  created_at timestamptz not null default now(),
  primary key (meeting_id, user_id)
);

create index if not exists management_tasks_assigned_to_user_idx
  on public.management_tasks (assigned_to_user_id);
create index if not exists management_instructions_sender_user_idx
  on public.management_instructions (sender_user_id);
create index if not exists management_instruction_recipients_user_idx
  on public.management_instruction_recipients (recipient_user_id);

alter table public.management_meeting_participants enable row level security;

comment on column public.management_tasks.assigned_to_user_id is
  'Canonical employee identity; assigned_to text is retained as a legacy display snapshot.';
comment on column public.management_instructions.sender_user_id is
  'Canonical sender identity; sender text is retained for legacy display/history.';
comment on column public.management_instruction_recipients.recipient_user_id is
  'Canonical recipient identity; recipient_name text is retained for legacy display/history.';
comment on table public.management_meeting_participants is
  'Normalized meeting attendees keyed by Auth-linked employee UUID; attendees JSONB remains during transition.';

commit;
