-- ALM ERP authorization: confirmed Full ERP Access grants
-- Draft migration for isolated Supabase testing only. NOT applied to any database.
-- Confirmed: Anass is the sole Super Admin. Wael, Karim and Shadi use full_access.
-- full_access receives all-project operational/commercial CRUD and file upload actions.
-- Project-master deletion, system administration, management records and Tenders are excluded.
-- Tenders are granted per verified Auth UUID only (Anass/Wael/Karim: view/create).

begin;

insert into public.app_permissions (permission_key, module, action, description)
values
  ('projects.view', 'projects', 'view', 'View project records across all projects.'),
  ('projects.create', 'projects', 'create', 'Create project records.'),
  ('projects.edit', 'projects', 'edit', 'Edit project records.'),
  ('projects.delete', 'projects', 'delete', 'Delete a project master record; reserved to Super Admin.'),
  ('drawings.view', 'drawings', 'view', 'View drawing metadata and authorized files.'),
  ('drawings.create', 'drawings', 'create', 'Create drawing metadata.'),
  ('drawings.edit', 'drawings', 'edit', 'Edit drawing metadata.'),
  ('drawings.delete', 'drawings', 'delete', 'Delete drawing metadata and associated authorized file.'),
  ('drawings.upload', 'drawings', 'upload', 'Upload or replace drawing files.'),
  ('documents.view', 'documents', 'view', 'View document metadata and authorized files.'),
  ('documents.create', 'documents', 'create', 'Create document metadata.'),
  ('documents.edit', 'documents', 'edit', 'Edit document metadata.'),
  ('documents.delete', 'documents', 'delete', 'Delete document metadata and associated authorized file.'),
  ('documents.upload', 'documents', 'upload', 'Upload or replace document files.'),
  ('boq.view', 'boq', 'view', 'View BOQ metadata and authorized files.'),
  ('boq.create', 'boq', 'create', 'Create BOQ metadata.'),
  ('boq.edit', 'boq', 'edit', 'Edit BOQ metadata.'),
  ('boq.delete', 'boq', 'delete', 'Delete BOQ metadata and associated authorized file.'),
  ('boq.upload', 'boq', 'upload', 'Upload or replace BOQ files.'),
  ('weekly_reports.view', 'weekly_reports', 'view', 'View weekly reports and report files.'),
  ('weekly_reports.create', 'weekly_reports', 'create', 'Create weekly reports.'),
  ('weekly_reports.edit', 'weekly_reports', 'edit', 'Edit weekly reports and report metadata.'),
  ('weekly_reports.delete', 'weekly_reports', 'delete', 'Delete weekly reports and associated report files.'),
  ('weekly_reports.upload', 'weekly_reports', 'upload', 'Upload or replace report files.'),
  ('equipment.view', 'equipment', 'view', 'View project equipment records.'),
  ('equipment.create', 'equipment', 'create', 'Create project equipment records.'),
  ('equipment.edit', 'equipment', 'edit', 'Edit project equipment records.'),
  ('equipment.delete', 'equipment', 'delete', 'Delete project equipment records.'),
  ('manpower.view', 'manpower', 'view', 'View project manpower records.'),
  ('manpower.create', 'manpower', 'create', 'Create project manpower records.'),
  ('manpower.edit', 'manpower', 'edit', 'Edit project manpower records.'),
  ('manpower.delete', 'manpower', 'delete', 'Delete project manpower records.'),
  ('payments.view', 'payments', 'view', 'View project payment records.'),
  ('payments.create', 'payments', 'create', 'Create project payment records.'),
  ('payments.edit', 'payments', 'edit', 'Edit project payment records.'),
  ('payments.delete', 'payments', 'delete', 'Delete project payment records and associated authorized files.'),
  ('variations.view', 'variations', 'view', 'View project variations and payment stages.'),
  ('variations.create', 'variations', 'create', 'Create project variations and payment stages.'),
  ('variations.edit', 'variations', 'edit', 'Edit project variations and payment stages.'),
  ('variations.delete', 'variations', 'delete', 'Delete project variations, payment stages and associated authorized files.'),
  ('subcontractors.view', 'subcontractors', 'view', 'View subcontractors, work items and progress stages.'),
  ('subcontractors.create', 'subcontractors', 'create', 'Create subcontractors, work items and progress stages.'),
  ('subcontractors.edit', 'subcontractors', 'edit', 'Edit subcontractors, work items and progress stages.'),
  ('subcontractors.delete', 'subcontractors', 'delete', 'Delete subcontractors, work items, progress stages and associated authorized files.'),
  ('project_todos.view', 'project_todos', 'view', 'View project To-Do records.'),
  ('project_todos.create', 'project_todos', 'create', 'Create project To-Do records.'),
  ('project_todos.edit', 'project_todos', 'edit', 'Edit project To-Do records.'),
  ('project_todos.delete', 'project_todos', 'delete', 'Delete project To-Do records.'),
  ('progress_pictures.view', 'progress_pictures', 'view', 'View project progress picture Drive links.'),
  ('progress_pictures.create', 'progress_pictures', 'create', 'Create project progress picture Drive links.'),
  ('progress_pictures.edit', 'progress_pictures', 'edit', 'Edit project progress picture Drive links.'),
  ('progress_pictures.delete', 'progress_pictures', 'delete', 'Delete project progress picture Drive links.'),
  ('tenders.view', 'tenders', 'view', 'View tenders, folders, document metadata and authorized tender files; explicit user grant only.'),
  ('tenders.create', 'tenders', 'create', 'Create tenders, folders, document metadata and upload authorized tender files; explicit user grant only.')
on conflict (permission_key) do update
set module = excluded.module,
    action = excluded.action,
    description = excluded.description;

-- Idempotent role grant: only the approved Full ERP Access role receives these keys.
-- No permission is seeded for management, system administration, or tenders.
insert into public.role_permissions (role_key, permission_key)
values
  ('full_access', 'projects.view'),
  ('full_access', 'projects.create'),
  ('full_access', 'projects.edit'),
  ('full_access', 'drawings.view'),
  ('full_access', 'drawings.create'),
  ('full_access', 'drawings.edit'),
  ('full_access', 'drawings.delete'),
  ('full_access', 'drawings.upload'),
  ('full_access', 'documents.view'),
  ('full_access', 'documents.create'),
  ('full_access', 'documents.edit'),
  ('full_access', 'documents.delete'),
  ('full_access', 'documents.upload'),
  ('full_access', 'boq.view'),
  ('full_access', 'boq.create'),
  ('full_access', 'boq.edit'),
  ('full_access', 'boq.delete'),
  ('full_access', 'boq.upload'),
  ('full_access', 'weekly_reports.view'),
  ('full_access', 'weekly_reports.create'),
  ('full_access', 'weekly_reports.edit'),
  ('full_access', 'weekly_reports.delete'),
  ('full_access', 'weekly_reports.upload'),
  ('full_access', 'equipment.view'),
  ('full_access', 'equipment.create'),
  ('full_access', 'equipment.edit'),
  ('full_access', 'equipment.delete'),
  ('full_access', 'manpower.view'),
  ('full_access', 'manpower.create'),
  ('full_access', 'manpower.edit'),
  ('full_access', 'manpower.delete'),
  ('full_access', 'payments.view'),
  ('full_access', 'payments.create'),
  ('full_access', 'payments.edit'),
  ('full_access', 'payments.delete'),
  ('full_access', 'variations.view'),
  ('full_access', 'variations.create'),
  ('full_access', 'variations.edit'),
  ('full_access', 'variations.delete'),
  ('full_access', 'subcontractors.view'),
  ('full_access', 'subcontractors.create'),
  ('full_access', 'subcontractors.edit'),
  ('full_access', 'subcontractors.delete'),
  ('full_access', 'project_todos.view'),
  ('full_access', 'project_todos.create'),
  ('full_access', 'project_todos.edit'),
  ('full_access', 'project_todos.delete'),
  ('full_access', 'progress_pictures.view'),
  ('full_access', 'progress_pictures.create'),
  ('full_access', 'progress_pictures.edit'),
  ('full_access', 'progress_pictures.delete')
on conflict (role_key, permission_key) do nothing;

comment on table public.role_permissions is
  'Role grants are explicit. full_access has operational/commercial CRUD and upload grants; project-master delete, management, system administration and tenders are excluded.';

commit;
