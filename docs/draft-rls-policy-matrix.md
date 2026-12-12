# ALM ERP — Draft RLS Policy Matrix (Authorization Blueprint)

**Status:** Policy blueprint aligned with drafted migrations 006–007; staging validation required before any live application.  
**Branch:** `alm-erp-production`  
**Live Supabase changes:** None.  
**Production deployment:** None.

## 1. Purpose and enforcement model

This document translates the confirmed business decisions and inspected live schema into an operation-by-operation RLS blueprint. It is not an executable migration and does not authorize changing the live database.

Every business-table policy must require an active authenticated ALM profile. For project-owned records, authorization must additionally validate the record's real owning project and the required module/action permission. UI visibility is not an authorization control.

Operation mapping:

| Database operation | Permission gate |
|---|---|
| SELECT | `<module>.view` |
| INSERT | `<module>.create` or the module's explicit upload permission |
| UPDATE | `<module>.edit`; approval/state transitions require the distinct `<module>.approve` permission |
| DELETE | `<module>.delete` |
| File INSERT | matching module upload/create permission and metadata/path association |
| File SELECT/download | matching module view permission and metadata/path association |
| File UPDATE/upsert | explicit upload/edit permission; do not infer from view |
| File DELETE | matching module delete permission |

For UPDATE, the old row must pass `USING` and the new row must pass `WITH CHECK`. Protect project IDs, parent IDs, creator IDs, and ownership fields against unauthorized reassignment. Approval should be a constrained state transition, not an unrestricted update of every column.

## 2. Confirmed role-level boundaries

| Role / identity | Project scope | Confirmed authority | Explicit exclusions |
|---|---|---|---|
| Super Admin — Anass Shoufi | All projects | All project modules, system administration, employee/account administration, role and project-access administration, security configuration | Tenders still use the explicit tender allow-list and only view/add under the confirmed tender rule |
| Full ERP Access — Wael, Karim, Shadi | All projects | All approved operational/commercial modules: view, create, edit, delete and file upload/delete, including To-Dos and progress-picture links | No employee/account provisioning, role assignment, project-access administration, or system/security configuration; project-master deletion and management records are withheld; tender access remains limited to the separate Anass/Wael/Karim allow-list |
| General Manager | All projects | All operational and commercial modules, including Payments and Variations, with applicable workflow approval actions | No employee account provisioning/deactivation, role assignment, project-access administration, or system/security configuration; no tender access by role alone |
| Project Manager | Assigned projects only (proposed scope) | Not finally approved | No role grants should be seeded yet |
| Site Engineer | Assigned projects only (proposed scope) | Not finally approved | No role grants should be seeded yet |
| QS / Commercial | Assigned projects plus approved tender scope (proposed) | Not finally approved | No role grants should be seeded yet |
| Procurement | Assigned projects; tender scope only if separately authorized (proposed) | Not finally approved | No role grants should be seeded yet |
| Finance | Project/company scope not finalized | Not finally approved | No role grants should be seeded yet |
| Read Only | Explicitly assigned projects (proposed) | Not finally approved | No role grants should be seeded yet |

**Important:** Full ERP Access explicitly includes DELETE for operational and commercial module records and associated files, subject to module ownership, parent-record, and project-scope checks. Deleting the project master itself is reserved to Super Admin because it cascades across the project. Management records remain Super Admin-only until their company-wide visibility rules are approved. Do not extend Full Access to user/security administration or Tenders. Tender UPDATE/DELETE are denied to everyone, including Super Admin.

## 3. Tender exception — company-wide allow-list

Tenders are not project-scoped. Only Anass Shoufi, Wael, and Karim may have:
- SELECT on `tenders`, `tender_folders`, and `tender_documents`.
- INSERT on those tables for adding tenders, folders, and documents.
- Authorized download/upload of tender files, subject to matching metadata and Storage paths.

No UPDATE or DELETE is allowed under the current decision, including for Super Admin. General Manager, Shadi, and all other employees receive no tender access by role alone. The allow-list must use verified production Auth UUIDs, not display names or the test account UUIDs. Wael and Karim receive no other permission from tender membership.

The helper `can_access_tender_permission(text)` is intended to accept only `tenders.view` and `tenders.create`, with explicit user grants. Confirm actual helper behavior in a disposable database before relying on it.

## 4. Table-to-module and parent authorization map

| Table(s) | Module permission namespace | Ownership / RLS predicate |
|---|---|---|
| `projects` | `projects.*` | Direct project row; all-project scope for confirmed Super Admin, Full ERP Access, or separately assigned General Manager; otherwise approved project assignment and role permission |
| `drawing_folders`, `drawings` | `drawings.*` | Direct `project_id`; drawing row and folder must resolve to same project |
| `document_folders`, `documents` | `documents.*` | Direct `project_id`; document row and folder must resolve to same project |
| `boq_folders`, `boq_files` | `boq.*` | Direct `project_id`; BOQ file and folder must resolve to same project |
| `report_folders`, `report_files` | `weekly_reports.*` or a separately approved `reports.*` namespace | Direct `project_id`; report file and folder must resolve to same project; permission namespace must be made consistent before seeding |
| `weekly_reports` | `weekly_reports.*` | Direct `project_id` |
| `equipment` | `equipment.*` | Direct `project_id` |
| `manpower_records` | `manpower.*` | Direct `project_id` |
| `payments` | `payments.*` | Direct `project_id`; approval separate from ordinary edit |
| `variations` | `variations.*` | Direct `project_id`; approval separate from ordinary edit |
| `variation_payment_stages` | `variations.*` or a separately approved payment-stage namespace | Parent chain `variation_payment_stages -> variations.project_id`; do not trust client project IDs |
| `subcontractors` | `subcontractors.*` | Direct `project_id` |
| `subcontractor_work_items` | `subcontractors.*` | Parent chain `work_items -> subcontractors.project_id` |
| `subcontractor_progress_stages` | `subcontractors.*` | Parent chain `stages -> work_items -> subcontractors.project_id` |
| `tenders` | `tenders.view/create` only | Company-wide explicit user grant; no project assignment |
| `tender_folders`, `tender_documents` | `tenders.view/create` only | Parent chain to tender; explicit user grant; folder/document must share tender ID |
| `management_tasks` | `management.*` | Company-wide; draft RLS is Super Admin-only until UUID-based visibility is approved |
| `management_instructions` | `management.*` | Company-wide; draft RLS is Super Admin-only until sender/recipient UUID visibility is approved |
| `management_instruction_recipients` | `management.*` | Parent instruction visibility; draft RLS is Super Admin-only until recipient UUID rules are approved |
| `management_meetings` | `management.*` | Company-wide; draft RLS is Super Admin-only until participant UUID visibility is approved |
| `management_meeting_participants` | `management.*` | Parent meeting visibility plus participant UUID; created by migration 003; draft RLS is Super Admin-only |
| `project_todos` | `project_todos.*` | Direct `project_id`; dedicated To-Do CRUD permissions |
| `project_progress_picture_links` | `progress_pictures.*` | Direct `project_id`; one Google Drive folder URL per project in the audited frontend |
| `app_users` | `users.*` | Self-read and Super Admin administration; user cannot edit own role/is_active |
| `app_roles`, `app_permissions`, `role_permissions` | system/security administration | Super Admin only for administration; ordinary users should not mutate catalogues |
| `user_project_access`, `user_permission_grants` | `access.assign` / system administration | Super Admin only; no self-grant or self-revoke |
| `audit_log` | `audit.view` | Read-only to explicitly authorized users; inserts only from trusted database logic; no app-user update/delete |

## 5. Operation matrix template

For each module, implement separate policies and test cases:

| Module | SELECT | INSERT | UPDATE | DELETE | Approval |
|---|---|---|---|---|---|
| Projects | `projects.view` | `projects.create` | `projects.edit` | Super Admin only | Not currently defined |
| Drawings | `drawings.view` | `drawings.upload` | `drawings.edit` | `drawings.delete` | `drawings.approve` |
| Documents | `documents.view` | `documents.upload` | `documents.edit` | `documents.delete` | Not currently defined |
| BOQ | `boq.view` | `boq.upload` | `boq.edit` | `boq.delete` | Not currently defined |
| Weekly Reports | `weekly_reports.view` | `weekly_reports.create` | `weekly_reports.edit` | `weekly_reports.delete` | `weekly_reports.approve` / submit workflow |
| Equipment | `equipment.view` | `equipment.create` | `equipment.edit` | `equipment.delete` | Not currently defined |
| Manpower | `manpower.view` | `manpower.create` | `manpower.edit` | `manpower.delete` | Not currently defined |
| Payments | `payments.view` | `payments.create` | `payments.edit` | `payments.delete` | `payments.approve` |
| Variations | `variations.view` | `variations.create` | `variations.edit` | `variations.delete` | `variations.approve` |
| Subcontractors | `subcontractors.view` | `subcontractors.create` | `subcontractors.edit` | `subcontractors.delete` | Not currently defined |\n| Project To-Dos | `project_todos.view` | `project_todos.create` | `project_todos.edit` | `project_todos.delete` | Not currently defined |\n| Progress Picture Links | `progress_pictures.view` | `progress_pictures.create` | `progress_pictures.edit` | `progress_pictures.delete` | Not currently defined |
| Tenders | Explicit grant only | Explicit grant only | Deny | Deny | Not currently defined |
| Management | `management.view` subject to identity/visibility rule | `management.tasks.manage` / `management.instructions.issue` / `management.meetings.manage` as applicable | Separate approved workflow | Not approved | Not currently defined |

For Full ERP Access, the eventual role-permission seed must include the approved view/create/edit/delete actions for every operational and commercial module in scope. This is a confirmed role decision, not evidence that those grants have already been seeded or enforced. Tender permissions remain separate explicit user grants and must not be inherited from Full ERP Access.

The key names above are proposed permission identifiers from the design catalogue. They are not a grant matrix. No role_permissions rows should be seeded for the unapproved roles yet.

## 6. Storage policy map — metadata-linked draft authored in migration 007

The schema has `storage_path` columns on BOQ, Documents, Drawings, Reports, Payments, Variation Payment Stages and Tender Documents; Subcontractor Progress Stages use `invoice_storage_path`.

Migration 007 authorizes Storage objects only when the exact object name equals a metadata path and the caller passes the matching module/tender permission. It does not treat a project/folder name prefix as proof of authorization. Preflight aborts if any populated metadata path has no matching `alm-files` object or if a path is duplicated across metadata records.

File lifecycle is metadata-first: create the metadata row with its final path, upload the object, and verify it. Delete the object before deleting the metadata row. Tender objects are view/create only through explicit grants, including for Super Admin. Legacy folder placeholders under `MANHATTAN/` are Super Admin-only; the unclassified root-level ZIP is denied to everyone until ownership is established.

Weekly-report photo data URLs, company logo and flagship image do not yet have approved metadata destinations and are not covered by the Storage policy. These remain integration blockers.

## 7. Current live-policy risk

Read-only inspection found broad permissive `FOR ALL` policies on the audited business tables, equivalent to active-user access, including tenders and indirect child tables. The `alm-files` Storage policy also permits any active user to manage any object in the bucket.

These policies must eventually be replaced, not merely supplemented with narrower permissive policies: PostgreSQL permissive policies combine with OR semantics. Adding a restrictive-looking permissive policy alongside the existing broad policy will not close access.

Any replacement migration must explicitly drop/replace the named broad policies in a reviewed, tested migration and verify both table grants and RLS behavior. No such migration is included here.

## 8. Critical implementation blockers

1. Approve exact grants for future Project Manager, Site Engineer, QS/Commercial, Procurement, Finance and Read Only roles before seeding them.
2. Decide Management module visibility and whether tasks, meetings and instructions are company-wide or recipient-specific. Migration 007 currently restricts these records to Super Admin.
3. Decide weekly-report annual recurrence before altering `UNIQUE(project_id, week_number)`.
4. Verify production Auth UUIDs for Anass, Wael and Karim before creating explicit tender grants; do not reuse test profile UUIDs.
5. Apply migrations 001–007 only to an isolated clone of the audited schema/policy/Storage baseline and pass the complete test matrix.
6. Implement the Supabase Auth/repository/Storage adapter and legacy browser data import before production cutover. The current `index.html` is browser-local and has no Supabase client.
7. Confirm the project-master deletion restriction: Full Access can delete records within projects, but cannot delete the project master row because it cascades across project data.
8. Review audit-event triggers, table/function grants and RLS bypass privileges during staging hardening.

## 9. Required negative and positive security tests

- Active user assigned Project A cannot SELECT/INSERT/UPDATE/DELETE Project B records.
- Changing a row's project_id or parent ID to another project is rejected.
- A child row cannot be accessed when its parent chain belongs to another project.
- Folder/file project mismatch is rejected even if a folder ID is supplied by the client.
- Unassigned active user cannot access project rows merely by knowing UUIDs.
- Inactive user cannot access rows or Storage objects.
- Full ERP Access users Wael, Karim, and Shadi can SELECT/INSERT/UPDATE/DELETE operational and commercial records and associated files across projects, subject to module ownership and parent-chain integrity.
- Full ERP Access users cannot administer employee identities, roles, project access, or system/security configuration.
- General Manager can access all operational/commercial project data and execute approved approval transitions, but cannot manage employee identities, roles, project access, or security settings.
- Super Admin can administer users and project access.
- Only the three verified tender UUIDs can view/add tender rows/files; all users, including Super Admin and General Manager by role alone, are denied tender update/delete. Shadi is denied all tender access.
- Wael/Karim tender grants do not authorize any project data.
- App users cannot write audit rows or modify/delete existing audit rows.
- Storage access is denied if the path does not exactly match an authorized database record.
- Removing project access immediately blocks both database and Storage access.

## 10. Safety boundary

Migrations 006 and 007 have now been authored on the development branch, alongside the earlier draft migrations. They are executable SQL drafts but have not been run. No live RLS/Storage policy, Auth account, role grant, project assignment, frontend code, production branch or deployment was changed. Apply only to an isolated clone after the runbook and test matrix are reviewed.
