-- ALM ERP operation-specific RLS replacement
-- Draft migration for isolated Supabase testing only. NOT applied to any database.
-- Replaces the audited broad active-user policies; do not apply until staging tests pass.
-- Full Access: project-scoped operational/commercial CRUD (except project-master DELETE).
-- Tenders: explicit Anass/Wael/Karim user grants, SELECT/INSERT only.
-- Management records: temporary Super Admin-only until UUID-based visibility is approved.
-- Storage: temporary Super Admin-only lockdown until frontend paths and metadata links are migrated.

begin;

do $preflight$
declare
  v_count integer;
  v_unmatched integer;
  v_duplicate integer;
begin
  select count(*) into v_count
  from pg_policies
  where schemaname = 'public'
    and tablename = any (array[
      'boq_files','boq_folders','document_folders','documents',
      'drawing_folders','drawings','equipment',
      'management_instruction_recipients','management_instructions',
      'management_meetings','management_tasks','manpower_records','payments',
      'project_progress_picture_links','project_todos','projects',
      'report_files','report_folders','subcontractor_progress_stages',
      'subcontractor_work_items','subcontractors','tender_documents',
      'tender_folders','tenders','variation_payment_stages','variations',
      'weekly_reports'
    ]);
  if v_count <> 27 then
    raise exception 'RLS preflight stopped: expected exactly 27 audited public policies, found %', v_count;
  end if;

  if exists (
    select 1
    from pg_policies p
    where p.schemaname = 'public'
      and p.tablename = any (array[
        'boq_files','boq_folders','document_folders','documents',
        'drawing_folders','drawings','equipment',
        'management_instruction_recipients','management_instructions',
        'management_meetings','management_tasks','manpower_records','payments',
        'project_progress_picture_links','project_todos','projects',
        'report_files','report_folders','subcontractor_progress_stages',
        'subcontractor_work_items','subcontractors','tender_documents',
        'tender_folders','tenders','variation_payment_stages','variations',
        'weekly_reports'
      ])
      and not (
        (p.tablename = 'boq_files' and p.policyname = 'Active ALM users manage BOQ files') or
        (p.tablename = 'boq_folders' and p.policyname = 'Active ALM users manage BOQ folders') or
        (p.tablename = 'document_folders' and p.policyname = 'Active ALM users manage document folders') or
        (p.tablename = 'documents' and p.policyname = 'Active ALM users manage documents') or
        (p.tablename = 'drawing_folders' and p.policyname = 'Active ALM users manage drawing folders') or
        (p.tablename = 'drawings' and p.policyname = 'Active ALM users manage drawings') or
        (p.tablename = 'equipment' and p.policyname = 'Active ALM users manage equipment') or
        (p.tablename = 'management_instruction_recipients' and p.policyname = 'Active ALM users manage instruction recipients') or
        (p.tablename = 'management_instructions' and p.policyname = 'Active ALM users manage management instructions') or
        (p.tablename = 'management_meetings' and p.policyname = 'Active ALM users manage management meetings') or
        (p.tablename = 'management_tasks' and p.policyname = 'Active ALM users manage management tasks') or
        (p.tablename = 'manpower_records' and p.policyname = 'Active ALM users manage manpower') or
        (p.tablename = 'payments' and p.policyname = 'Active ALM users manage payments') or
        (p.tablename = 'project_progress_picture_links' and p.policyname = 'Active ALM users manage progress picture links') or
        (p.tablename = 'project_todos' and p.policyname = 'Active ALM users manage project todos') or
        (p.tablename = 'projects' and p.policyname = 'Active ALM users full project access') or
        (p.tablename = 'report_files' and p.policyname = 'Active ALM users manage report files') or
        (p.tablename = 'report_folders' and p.policyname = 'Active ALM users manage report folders') or
        (p.tablename = 'subcontractor_progress_stages' and p.policyname = 'Active ALM users manage subcontractor stages') or
        (p.tablename = 'subcontractor_work_items' and p.policyname = 'Active ALM users manage subcontractor work items') or
        (p.tablename = 'subcontractors' and p.policyname = 'Active ALM users manage subcontractors') or
        (p.tablename = 'tender_documents' and p.policyname = 'Active ALM users manage tender documents') or
        (p.tablename = 'tender_folders' and p.policyname = 'Active ALM users manage tender folders') or
        (p.tablename = 'tenders' and p.policyname = 'Active ALM users manage tenders') or
        (p.tablename = 'variation_payment_stages' and p.policyname = 'Active ALM users manage variation payment stages') or
        (p.tablename = 'variations' and p.policyname = 'Active ALM users manage variations') or
        (p.tablename = 'weekly_reports' and p.policyname = 'Active ALM users manage weekly reports')
      )
  ) then
    raise exception 'RLS preflight stopped: unexpected policy found on an audited table';
  end if;

  select count(*) into v_count
  from pg_policies
  where schemaname = 'storage'
    and tablename = 'objects';
  if v_count <> 1 or not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'ALM active users manage alm-files'
  ) then
    raise exception 'Storage preflight stopped: expected the single audited broad alm-files policy; inspect current Storage policies first';
  end if;

  if to_regprocedure('public.can_access_project_permission(uuid,text)') is null
     or to_regprocedure('public.can_access_tender_permission(text)') is null
     or to_regprocedure('public.has_role(text)') is null then
    raise exception 'RLS preflight stopped: required authorization helpers are missing';
  end if;

  -- Every populated metadata path must resolve to an existing private-bucket object.
  with paths as (
    select storage_path as object_name from public.boq_files where storage_path is not null
    union all select storage_path from public.documents where storage_path is not null
    union all select storage_path from public.drawings where storage_path is not null
    union all select storage_path from public.report_files where storage_path is not null
    union all select storage_path from public.payments where storage_path is not null
    union all select storage_path from public.variation_payment_stages where storage_path is not null
    union all select invoice_storage_path from public.subcontractor_progress_stages where invoice_storage_path is not null
    union all select storage_path from public.tender_documents where storage_path is not null
  )
  select count(*) into v_unmatched
  from paths p
  where not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'alm-files' and o.name = p.object_name
  );
  if v_unmatched > 0 then
    raise exception 'Storage preflight stopped: % metadata paths do not match an alm-files object', v_unmatched;
  end if;

  with paths as (
    select storage_path as object_name from public.boq_files where storage_path is not null
    union all select storage_path from public.documents where storage_path is not null
    union all select storage_path from public.drawings where storage_path is not null
    union all select storage_path from public.report_files where storage_path is not null
    union all select storage_path from public.payments where storage_path is not null
    union all select storage_path from public.variation_payment_stages where storage_path is not null
    union all select invoice_storage_path from public.subcontractor_progress_stages where invoice_storage_path is not null
    union all select storage_path from public.tender_documents where storage_path is not null
  )
  select count(*) into v_duplicate
  from (
    select object_name from paths group by object_name having count(*) > 1
  ) d;
  if v_duplicate > 0 then
    raise exception 'Storage preflight stopped: % metadata object paths are duplicated across records', v_duplicate;
  end if;
end
$preflight$;

-- Replace every audited broad policy, rather than adding permissive policies beside it.
do $drop_policies$
declare
  p record;
begin
  for p in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = any (array[
        'boq_files','boq_folders','document_folders','documents',
        'drawing_folders','drawings','equipment',
        'management_instruction_recipients','management_instructions',
        'management_meetings','management_tasks','manpower_records','payments',
        'project_progress_picture_links','project_todos','projects',
        'report_files','report_folders','subcontractor_progress_stages',
        'subcontractor_work_items','subcontractors','tender_documents',
        'tender_folders','tenders','variation_payment_stages','variations',
        'weekly_reports'
      ])
  loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end
$drop_policies$;


create policy "erp_projects_select" on public.projects
for select to authenticated
using (public.can_access_project_permission(id, 'projects.view'));

create policy "erp_projects_insert" on public.projects
for insert to authenticated
with check (public.can_access_project_permission(id, 'projects.create'));

create policy "erp_projects_update" on public.projects
for update to authenticated
using (public.can_access_project_permission(id, 'projects.edit'))
with check (public.can_access_project_permission(id, 'projects.edit'));

create policy "erp_projects_delete" on public.projects
for delete to authenticated
using (public.can_access_project_permission(id, 'projects.delete'));

create policy "erp_boqfolders_select" on public.boq_folders
for select to authenticated
using (public.can_access_project_permission(project_id, 'boq.view'));

create policy "erp_boqfolders_insert" on public.boq_folders
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'boq.create'));

create policy "erp_boqfolders_update" on public.boq_folders
for update to authenticated
using (public.can_access_project_permission(project_id, 'boq.edit'))
with check (public.can_access_project_permission(project_id, 'boq.edit'));

create policy "erp_boqfolders_delete" on public.boq_folders
for delete to authenticated
using (public.can_access_project_permission(project_id, 'boq.delete'));

create policy "erp_boqfiles_select" on public.boq_files
for select to authenticated
using (public.can_access_project_permission(project_id, 'boq.view'));

create policy "erp_boqfiles_insert" on public.boq_files
for insert to authenticated
with check ((public.can_access_project_permission(project_id, 'boq.create') or public.can_access_project_permission(project_id, 'boq.upload')));

create policy "erp_boqfiles_update" on public.boq_files
for update to authenticated
using (public.can_access_project_permission(project_id, 'boq.edit'))
with check (public.can_access_project_permission(project_id, 'boq.edit'));

create policy "erp_boqfiles_delete" on public.boq_files
for delete to authenticated
using (public.can_access_project_permission(project_id, 'boq.delete'));

create policy "erp_documentfolders_select" on public.document_folders
for select to authenticated
using (public.can_access_project_permission(project_id, 'documents.view'));

create policy "erp_documentfolders_insert" on public.document_folders
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'documents.create'));

create policy "erp_documentfolders_update" on public.document_folders
for update to authenticated
using (public.can_access_project_permission(project_id, 'documents.edit'))
with check (public.can_access_project_permission(project_id, 'documents.edit'));

create policy "erp_documentfolders_delete" on public.document_folders
for delete to authenticated
using (public.can_access_project_permission(project_id, 'documents.delete'));

create policy "erp_documents_select" on public.documents
for select to authenticated
using (public.can_access_project_permission(project_id, 'documents.view'));

create policy "erp_documents_insert" on public.documents
for insert to authenticated
with check ((public.can_access_project_permission(project_id, 'documents.create') or public.can_access_project_permission(project_id, 'documents.upload')));

create policy "erp_documents_update" on public.documents
for update to authenticated
using (public.can_access_project_permission(project_id, 'documents.edit'))
with check (public.can_access_project_permission(project_id, 'documents.edit'));

create policy "erp_documents_delete" on public.documents
for delete to authenticated
using (public.can_access_project_permission(project_id, 'documents.delete'));

create policy "erp_drawingfolders_select" on public.drawing_folders
for select to authenticated
using (public.can_access_project_permission(project_id, 'drawings.view'));

create policy "erp_drawingfolders_insert" on public.drawing_folders
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'drawings.create'));

create policy "erp_drawingfolders_update" on public.drawing_folders
for update to authenticated
using (public.can_access_project_permission(project_id, 'drawings.edit'))
with check (public.can_access_project_permission(project_id, 'drawings.edit'));

create policy "erp_drawingfolders_delete" on public.drawing_folders
for delete to authenticated
using (public.can_access_project_permission(project_id, 'drawings.delete'));

create policy "erp_drawings_select" on public.drawings
for select to authenticated
using (public.can_access_project_permission(project_id, 'drawings.view'));

create policy "erp_drawings_insert" on public.drawings
for insert to authenticated
with check ((public.can_access_project_permission(project_id, 'drawings.create') or public.can_access_project_permission(project_id, 'drawings.upload')));

create policy "erp_drawings_update" on public.drawings
for update to authenticated
using (public.can_access_project_permission(project_id, 'drawings.edit'))
with check (public.can_access_project_permission(project_id, 'drawings.edit'));

create policy "erp_drawings_delete" on public.drawings
for delete to authenticated
using (public.can_access_project_permission(project_id, 'drawings.delete'));

create policy "erp_reportfolders_select" on public.report_folders
for select to authenticated
using (public.can_access_project_permission(project_id, 'weekly_reports.view'));

create policy "erp_reportfolders_insert" on public.report_folders
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'weekly_reports.create'));

create policy "erp_reportfolders_update" on public.report_folders
for update to authenticated
using (public.can_access_project_permission(project_id, 'weekly_reports.edit'))
with check (public.can_access_project_permission(project_id, 'weekly_reports.edit'));

create policy "erp_reportfolders_delete" on public.report_folders
for delete to authenticated
using (public.can_access_project_permission(project_id, 'weekly_reports.delete'));

create policy "erp_reportfiles_select" on public.report_files
for select to authenticated
using (public.can_access_project_permission(project_id, 'weekly_reports.view'));

create policy "erp_reportfiles_insert" on public.report_files
for insert to authenticated
with check ((public.can_access_project_permission(project_id, 'weekly_reports.create') or public.can_access_project_permission(project_id, 'weekly_reports.upload')));

create policy "erp_reportfiles_update" on public.report_files
for update to authenticated
using (public.can_access_project_permission(project_id, 'weekly_reports.edit'))
with check (public.can_access_project_permission(project_id, 'weekly_reports.edit'));

create policy "erp_reportfiles_delete" on public.report_files
for delete to authenticated
using (public.can_access_project_permission(project_id, 'weekly_reports.delete'));

create policy "erp_weeklyreports_select" on public.weekly_reports
for select to authenticated
using (public.can_access_project_permission(project_id, 'weekly_reports.view'));

create policy "erp_weeklyreports_insert" on public.weekly_reports
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'weekly_reports.create'));

create policy "erp_weeklyreports_update" on public.weekly_reports
for update to authenticated
using (public.can_access_project_permission(project_id, 'weekly_reports.edit'))
with check (public.can_access_project_permission(project_id, 'weekly_reports.edit'));

create policy "erp_weeklyreports_delete" on public.weekly_reports
for delete to authenticated
using (public.can_access_project_permission(project_id, 'weekly_reports.delete'));

create policy "erp_equipment_select" on public.equipment
for select to authenticated
using (public.can_access_project_permission(project_id, 'equipment.view'));

create policy "erp_equipment_insert" on public.equipment
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'equipment.create'));

create policy "erp_equipment_update" on public.equipment
for update to authenticated
using (public.can_access_project_permission(project_id, 'equipment.edit'))
with check (public.can_access_project_permission(project_id, 'equipment.edit'));

create policy "erp_equipment_delete" on public.equipment
for delete to authenticated
using (public.can_access_project_permission(project_id, 'equipment.delete'));

create policy "erp_manpowerrecords_select" on public.manpower_records
for select to authenticated
using (public.can_access_project_permission(project_id, 'manpower.view'));

create policy "erp_manpowerrecords_insert" on public.manpower_records
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'manpower.create'));

create policy "erp_manpowerrecords_update" on public.manpower_records
for update to authenticated
using (public.can_access_project_permission(project_id, 'manpower.edit'))
with check (public.can_access_project_permission(project_id, 'manpower.edit'));

create policy "erp_manpowerrecords_delete" on public.manpower_records
for delete to authenticated
using (public.can_access_project_permission(project_id, 'manpower.delete'));

create policy "erp_payments_select" on public.payments
for select to authenticated
using (public.can_access_project_permission(project_id, 'payments.view'));

create policy "erp_payments_insert" on public.payments
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'payments.create'));

create policy "erp_payments_update" on public.payments
for update to authenticated
using (public.can_access_project_permission(project_id, 'payments.edit'))
with check (public.can_access_project_permission(project_id, 'payments.edit'));

create policy "erp_payments_delete" on public.payments
for delete to authenticated
using (public.can_access_project_permission(project_id, 'payments.delete'));

create policy "erp_variations_select" on public.variations
for select to authenticated
using (public.can_access_project_permission(project_id, 'variations.view'));

create policy "erp_variations_insert" on public.variations
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'variations.create'));

create policy "erp_variations_update" on public.variations
for update to authenticated
using (public.can_access_project_permission(project_id, 'variations.edit'))
with check (public.can_access_project_permission(project_id, 'variations.edit'));

create policy "erp_variations_delete" on public.variations
for delete to authenticated
using (public.can_access_project_permission(project_id, 'variations.delete'));

create policy "erp_subcontractors_select" on public.subcontractors
for select to authenticated
using (public.can_access_project_permission(project_id, 'subcontractors.view'));

create policy "erp_subcontractors_insert" on public.subcontractors
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'subcontractors.create'));

create policy "erp_subcontractors_update" on public.subcontractors
for update to authenticated
using (public.can_access_project_permission(project_id, 'subcontractors.edit'))
with check (public.can_access_project_permission(project_id, 'subcontractors.edit'));

create policy "erp_subcontractors_delete" on public.subcontractors
for delete to authenticated
using (public.can_access_project_permission(project_id, 'subcontractors.delete'));

create policy "erp_projecttodos_select" on public.project_todos
for select to authenticated
using (public.can_access_project_permission(project_id, 'project_todos.view'));

create policy "erp_projecttodos_insert" on public.project_todos
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'project_todos.create'));

create policy "erp_projecttodos_update" on public.project_todos
for update to authenticated
using (public.can_access_project_permission(project_id, 'project_todos.edit'))
with check (public.can_access_project_permission(project_id, 'project_todos.edit'));

create policy "erp_projecttodos_delete" on public.project_todos
for delete to authenticated
using (public.can_access_project_permission(project_id, 'project_todos.delete'));

create policy "erp_projectprogresspicturelinks_select" on public.project_progress_picture_links
for select to authenticated
using (public.can_access_project_permission(project_id, 'progress_pictures.view'));

create policy "erp_projectprogresspicturelinks_insert" on public.project_progress_picture_links
for insert to authenticated
with check (public.can_access_project_permission(project_id, 'progress_pictures.create'));

create policy "erp_projectprogresspicturelinks_update" on public.project_progress_picture_links
for update to authenticated
using (public.can_access_project_permission(project_id, 'progress_pictures.edit'))
with check (public.can_access_project_permission(project_id, 'progress_pictures.edit'));

create policy "erp_projectprogresspicturelinks_delete" on public.project_progress_picture_links
for delete to authenticated
using (public.can_access_project_permission(project_id, 'progress_pictures.delete'));

-- Indirect child rows: derive the project from the verified parent chain, never client input.
create policy "erp_subcontractorworkitems_select" on public.subcontractor_work_items
for select to authenticated
using (exists (
  select 1 from public.subcontractors s
  where s.id = subcontractor_id
    and public.can_access_project_permission(s.project_id, 'subcontractors.view')
));

create policy "erp_subcontractorworkitems_insert" on public.subcontractor_work_items
for insert to authenticated
with check (exists (
  select 1 from public.subcontractors s
  where s.id = subcontractor_id
    and public.can_access_project_permission(s.project_id, 'subcontractors.create')
));

create policy "erp_subcontractorworkitems_update" on public.subcontractor_work_items
for update to authenticated
using (exists (
  select 1 from public.subcontractors s
  where s.id = subcontractor_id
    and public.can_access_project_permission(s.project_id, 'subcontractors.edit')
))
with check (exists (
  select 1 from public.subcontractors s
  where s.id = subcontractor_id
    and public.can_access_project_permission(s.project_id, 'subcontractors.edit')
));

create policy "erp_subcontractorworkitems_delete" on public.subcontractor_work_items
for delete to authenticated
using (exists (
  select 1 from public.subcontractors s
  where s.id = subcontractor_id
    and public.can_access_project_permission(s.project_id, 'subcontractors.delete')
));

create policy "erp_subcontractorprogressstages_select" on public.subcontractor_progress_stages
for select to authenticated
using (exists (
  select 1
  from public.subcontractor_work_items wi
  join public.subcontractors s on s.id = wi.subcontractor_id
  where wi.id = work_item_id
    and public.can_access_project_permission(s.project_id, 'subcontractors.view')
));

create policy "erp_subcontractorprogressstages_insert" on public.subcontractor_progress_stages
for insert to authenticated
with check (exists (
  select 1
  from public.subcontractor_work_items wi
  join public.subcontractors s on s.id = wi.subcontractor_id
  where wi.id = work_item_id
    and public.can_access_project_permission(s.project_id, 'subcontractors.create')
));

create policy "erp_subcontractorprogressstages_update" on public.subcontractor_progress_stages
for update to authenticated
using (exists (
  select 1
  from public.subcontractor_work_items wi
  join public.subcontractors s on s.id = wi.subcontractor_id
  where wi.id = work_item_id
    and public.can_access_project_permission(s.project_id, 'subcontractors.edit')
))
with check (exists (
  select 1
  from public.subcontractor_work_items wi
  join public.subcontractors s on s.id = wi.subcontractor_id
  where wi.id = work_item_id
    and public.can_access_project_permission(s.project_id, 'subcontractors.edit')
));

create policy "erp_subcontractorprogressstages_delete" on public.subcontractor_progress_stages
for delete to authenticated
using (exists (
  select 1
  from public.subcontractor_work_items wi
  join public.subcontractors s on s.id = wi.subcontractor_id
  where wi.id = work_item_id
    and public.can_access_project_permission(s.project_id, 'subcontractors.delete')
));

create policy "erp_variationpaymentstages_select" on public.variation_payment_stages
for select to authenticated
using (exists (
  select 1 from public.variations v
  where v.id = variation_id
    and public.can_access_project_permission(v.project_id, 'variations.view')
));

create policy "erp_variationpaymentstages_insert" on public.variation_payment_stages
for insert to authenticated
with check (exists (
  select 1 from public.variations v
  where v.id = variation_id
    and public.can_access_project_permission(v.project_id, 'variations.create')
));

create policy "erp_variationpaymentstages_update" on public.variation_payment_stages
for update to authenticated
using (exists (
  select 1 from public.variations v
  where v.id = variation_id
    and public.can_access_project_permission(v.project_id, 'variations.edit')
))
with check (exists (
  select 1 from public.variations v
  where v.id = variation_id
    and public.can_access_project_permission(v.project_id, 'variations.edit')
));

create policy "erp_variationpaymentstages_delete" on public.variation_payment_stages
for delete to authenticated
using (exists (
  select 1 from public.variations v
  where v.id = variation_id
    and public.can_access_project_permission(v.project_id, 'variations.delete')
));

-- Company-wide Tenders: explicit user grants only; SELECT and INSERT only.
create policy "erp_tenders_select" on public.tenders
for select to authenticated
using (public.can_access_tender_permission('tenders.view'));

create policy "erp_tenders_insert" on public.tenders
for insert to authenticated
with check (public.can_access_tender_permission('tenders.create'));

create policy "erp_tenderfolders_select" on public.tender_folders
for select to authenticated
using (
  exists (select 1 from public.tenders t where t.id = tender_id)
  and public.can_access_tender_permission('tenders.view')
);

create policy "erp_tenderfolders_insert" on public.tender_folders
for insert to authenticated
with check (
  exists (select 1 from public.tenders t where t.id = tender_id)
  and public.can_access_tender_permission('tenders.create')
);

create policy "erp_tenderdocuments_select" on public.tender_documents
for select to authenticated
using (
  exists (
    select 1 from public.tenders t where t.id = tender_id
  )
  and exists (
    select 1 from public.tender_folders f
    where f.id = folder_id and f.tender_id = tender_id
  )
  and public.can_access_tender_permission('tenders.view')
);

create policy "erp_tenderdocuments_insert" on public.tender_documents
for insert to authenticated
with check (
  exists (
    select 1 from public.tenders t where t.id = tender_id
  )
  and exists (
    select 1 from public.tender_folders f
    where f.id = folder_id and f.tender_id = tender_id
  )
  and public.can_access_tender_permission('tenders.create')
);

-- Management visibility has not yet been approved for non-admin roles.
-- Fail closed: only the sole Super Admin can access these company-wide records for now.
create policy "erp_managementtasks_superadmin" on public.management_tasks
for all to authenticated
using (public.has_role('super_admin'))
with check (public.has_role('super_admin'));

create policy "erp_managementmeetings_superadmin" on public.management_meetings
for all to authenticated
using (public.has_role('super_admin'))
with check (public.has_role('super_admin'));

create policy "erp_managementinstructions_superadmin" on public.management_instructions
for all to authenticated
using (public.has_role('super_admin'))
with check (public.has_role('super_admin'));

create policy "erp_managementrecipients_superadmin" on public.management_instruction_recipients
for all to authenticated
using (public.has_role('super_admin'))
with check (public.has_role('super_admin'));

-- New authorization catalogue and grant tables: Super Admin only.
create policy "erp_approles_superadmin" on public.app_roles
for all to authenticated
using (public.has_role('super_admin'))
with check (public.has_role('super_admin'));

create policy "erp_apppermissions_superadmin" on public.app_permissions
for all to authenticated
using (public.has_role('super_admin'))
with check (public.has_role('super_admin'));

create policy "erp_rolepermissions_superadmin" on public.role_permissions
for all to authenticated
using (public.has_role('super_admin'))
with check (public.has_role('super_admin'));

create policy "erp_userprojectaccess_superadmin" on public.user_project_access
for all to authenticated
using (public.has_role('super_admin'))
with check (public.has_role('super_admin'));

create policy "erp_userpermissiongrants_superadmin" on public.user_permission_grants
for all to authenticated
using (public.has_role('super_admin'))
with check (public.has_role('super_admin'));

create policy "erp_auditlog_select_superadmin" on public.audit_log
for select to authenticated
using (public.has_role('super_admin'));

-- The meeting participant table exists only after migration 003 is applied.
do $participants$
begin
  if to_regclass('public.management_meeting_participants') is not null then
    execute 'alter table public.management_meeting_participants enable row level security';
    execute 'create policy "erp_meetingparticipants_superadmin" on public.management_meeting_participants for all to authenticated using (public.has_role(''super_admin'')) with check (public.has_role(''super_admin''))';
  end if;
end
$participants$;

-- Narrow SECURITY DEFINER helper prevents RLS-hidden tender metadata from being
-- mistaken for a non-tender object by the Super Admin Storage policy.
create or replace function public.is_superadmin_non_tender_storage_path(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select p_object_name like 'MANHATTAN/%'
  and exists (
    select 1 from public.app_users au
    where au.user_id = (select auth.uid())
      and au.is_active is true
      and au.role = 'super_admin'
  )
  and not exists (
    select 1 from public.tender_documents td
    where td.storage_path = p_object_name
  );
$function$;

revoke all on function public.is_superadmin_non_tender_storage_path(text) from public, anon;
grant execute on function public.is_superadmin_non_tender_storage_path(text) to authenticated;

-- Exact metadata-path Storage authorization.
-- The metadata row must be created first with its final storage_path; upload second.
-- Delete the Storage object before deleting its metadata row.
-- Legacy MANHATTAN folder placeholders are Super Admin-only; the unclassified root ZIP is denied to everyone until classified.
-- Tender objects never inherit Super Admin bypass: explicit view/create grants only.

drop policy "ALM active users manage alm-files" on storage.objects;

create policy "ALM authorized project file select" on storage.objects
for select to authenticated
using (
  bucket_id = 'alm-files'
  and (
    (
      public.is_superadmin_non_tender_storage_path(name)
    )
    or exists (select 1 from public.boq_files x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'boq.view'))
    or exists (select 1 from public.documents x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'documents.view'))
    or exists (select 1 from public.drawings x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'drawings.view'))
    or exists (select 1 from public.report_files x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'weekly_reports.view'))
    or exists (select 1 from public.payments x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'payments.view'))
    or exists (
      select 1 from public.variation_payment_stages x
      join public.variations v on v.id = x.variation_id
      where x.storage_path = name and public.can_access_project_permission(v.project_id, 'variations.view')
    )
    or exists (
      select 1 from public.subcontractor_progress_stages x
      join public.subcontractor_work_items wi on wi.id = x.work_item_id
      join public.subcontractors s on s.id = wi.subcontractor_id
      where x.invoice_storage_path = name and public.can_access_project_permission(s.project_id, 'subcontractors.view')
    )
    or exists (
      select 1 from public.tender_documents td
      where td.storage_path = name
        and public.can_access_tender_permission('tenders.view')
    )
  )
);

create policy "ALM authorized project file insert" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'alm-files'
  and (
    (
      public.is_superadmin_non_tender_storage_path(name)
    )
    or exists (select 1 from public.boq_files x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'boq.upload'))
    or exists (select 1 from public.documents x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'documents.upload'))
    or exists (select 1 from public.drawings x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'drawings.upload'))
    or exists (select 1 from public.report_files x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'weekly_reports.upload'))
    or exists (select 1 from public.payments x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'payments.upload'))
    or exists (
      select 1 from public.variation_payment_stages x
      join public.variations v on v.id = x.variation_id
      where x.storage_path = name and public.can_access_project_permission(v.project_id, 'variations.upload')
    )
    or exists (
      select 1 from public.subcontractor_progress_stages x
      join public.subcontractor_work_items wi on wi.id = x.work_item_id
      join public.subcontractors s on s.id = wi.subcontractor_id
      where x.invoice_storage_path = name and public.can_access_project_permission(s.project_id, 'subcontractors.upload')
    )
    or exists (
      select 1 from public.tender_documents td
      where td.storage_path = name
        and public.can_access_tender_permission('tenders.create')
    )
  )
);

create policy "ALM authorized project file update" on storage.objects
for update to authenticated
using (
  bucket_id = 'alm-files'
  and (
    (
      public.is_superadmin_non_tender_storage_path(name)
    )
    or exists (select 1 from public.boq_files x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'boq.edit'))
    or exists (select 1 from public.documents x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'documents.edit'))
    or exists (select 1 from public.drawings x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'drawings.edit'))
    or exists (select 1 from public.report_files x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'weekly_reports.edit'))
    or exists (select 1 from public.payments x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'payments.edit'))
    or exists (
      select 1 from public.variation_payment_stages x
      join public.variations v on v.id = x.variation_id
      where x.storage_path = name and public.can_access_project_permission(v.project_id, 'variations.edit')
    )
    or exists (
      select 1 from public.subcontractor_progress_stages x
      join public.subcontractor_work_items wi on wi.id = x.work_item_id
      join public.subcontractors s on s.id = wi.subcontractor_id
      where x.invoice_storage_path = name and public.can_access_project_permission(s.project_id, 'subcontractors.edit')
    )
  )
)
with check (
  bucket_id = 'alm-files'
  and (
    (
      public.is_superadmin_non_tender_storage_path(name)
    )
    or exists (select 1 from public.boq_files x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'boq.edit'))
    or exists (select 1 from public.documents x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'documents.edit'))
    or exists (select 1 from public.drawings x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'drawings.edit'))
    or exists (select 1 from public.report_files x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'weekly_reports.edit'))
    or exists (select 1 from public.payments x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'payments.edit'))
    or exists (
      select 1 from public.variation_payment_stages x
      join public.variations v on v.id = x.variation_id
      where x.storage_path = name and public.can_access_project_permission(v.project_id, 'variations.edit')
    )
    or exists (
      select 1 from public.subcontractor_progress_stages x
      join public.subcontractor_work_items wi on wi.id = x.work_item_id
      join public.subcontractors s on s.id = wi.subcontractor_id
      where x.invoice_storage_path = name and public.can_access_project_permission(s.project_id, 'subcontractors.edit')
    )
  )
);

create policy "ALM authorized project file delete" on storage.objects
for delete to authenticated
using (
  bucket_id = 'alm-files'
  and (
    (
      public.is_superadmin_non_tender_storage_path(name)
    )
    or exists (select 1 from public.boq_files x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'boq.delete'))
    or exists (select 1 from public.documents x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'documents.delete'))
    or exists (select 1 from public.drawings x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'drawings.delete'))
    or exists (select 1 from public.report_files x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'weekly_reports.delete'))
    or exists (select 1 from public.payments x where x.storage_path = name and public.can_access_project_permission(x.project_id, 'payments.delete'))
    or exists (
      select 1 from public.variation_payment_stages x
      join public.variations v on v.id = x.variation_id
      where x.storage_path = name and public.can_access_project_permission(v.project_id, 'variations.delete')
    )
    or exists (
      select 1 from public.subcontractor_progress_stages x
      join public.subcontractor_work_items wi on wi.id = x.work_item_id
      join public.subcontractors s on s.id = wi.subcontractor_id
      where x.invoice_storage_path = name and public.can_access_project_permission(s.project_id, 'subcontractors.delete')
    )
  )
);

commit;
