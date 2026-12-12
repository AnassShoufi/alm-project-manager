# ALM ERP — Application Persistence Map

**Status:** Development analysis based on the current `index.html` on `alm-erp-production` and the previously inspected Supabase schema.  
**Purpose:** Map current browser persistence and application modules to the existing database.  
**Important:** This is a mapping proposal, not an instruction to apply schema changes. No database or production data was changed.

## 1. Evidence from the current application

The inspected `index.html` is approximately 1.58 MB and 69,434 lines. The current application uses browser persistence directly:

### Explicit localStorage keys found

| Browser key | Current application responsibility | Proposed server destination |
|---|---|---|
| `alm_projects` | Project register and project metadata | `projects` |
| `alm_subcontractor_trades` | Custom subcontractor trade/category list | Not represented by a confirmed dedicated table; decide whether to add a lookup table or store controlled configuration |
| `alm_company_logo` | Company logo used in application/weekly reports | Supabase Storage object + company settings metadata (no confirmed settings table) |
| `alm_drawings` | Drawing metadata/register | `drawings`, `drawing_folders` |
| `alm_tenders` | Tender register and tender metadata | `tenders`, `tender_folders`, `tender_documents` |
| `alm_management_tasks` | Management task records | `management_tasks` |
| `alm_management_meetings` | Management meeting/schedule records | `management_meetings` |
| `alm_management_instructions` | Management instructions | `management_instructions`, `management_instruction_recipients` |

The application also uses IndexedDB for binary file storage. The inspected code includes file save/get/delete routines for documents, drawings, reports, variations, and tenders. These files should move to the private `alm-files` Storage bucket; relational metadata remains in PostgreSQL.

The notification-user selector for management reminders is a browser preference, not a business record. It should be treated separately from authoritative management data and must not be used as an identity or authorization mechanism.

## 2. Module-to-table mapping

The following mapping uses the existing database tables already identified in the ALM ERP Supabase project. A table mapping does not prove every current UI field has an exact database column; column-level payload mapping is a separate task.

| Application module / feature | Existing database table(s) | Project scope / notes |
|---|---|---|
| Projects / Project Overview | `projects` | Company project register. `created_by` and timestamps already exist. |
| Project employee assignments | No dedicated table identified | Proposed `user_project_access`; not yet created. |
| Documents | `documents`, `document_folders` | Project-owned. File bytes move to Storage; DB stores object path and metadata. |
| BOQ | `boq_files`, `boq_folders` | Project-owned. Confirm whether BOQ rows are file metadata only or include structured BOQ line items elsewhere. |
| Drawings | `drawings`, `drawing_folders` | Project-owned. The `alm_drawings` local key is a current metadata source. |
| Reports | `report_files`, `report_folders` | Project-owned. File bytes move to Storage. |
| Weekly Reports | `weekly_reports` | Project-owned. JSONB sections currently hold report sections; review uniqueness on `(project_id, week_number)` before production use. |
| Progress Pictures | `project_progress_picture_links` | Project-owned links/metadata. Confirm whether image bytes are currently embedded, externally hosted, or stored in another file store. |
| Subcontractors | `subcontractors` | Project relationship exists in current schema. |
| Subcontractor Work Items | `subcontractor_work_items` | Child of subcontractors; confirm project scope is inherited safely through the parent relation if there is no direct `project_id`. |
| Subcontractor Progress Stages | `subcontractor_progress_stages` | Child of work items; enforce scope through the parent chain or add a reviewed direct scope key if needed. |
| Payments | `payments` | Project-owned; financial create/edit/approve permissions must be distinct. |
| Variations | `variations` | Project-owned; approval and financial status require controlled permissions. |
| Variation Payment Stages | `variation_payment_stages` | Child of variations; enforce parent variation access. |
| Manpower | `manpower_records` | Project-owned. |
| Equipment | `equipment` | Project-owned. |
| Project To-Do | `project_todos` | Project-owned. |
| Management Tasks | `management_tasks` | Current browser key `alm_management_tasks`; confirm whether all tasks are company-wide or some are project-linked. |
| Management Meetings | `management_meetings` | Current browser key `alm_management_meetings`; attendee visibility and reminder recipient rules need server-side design. |
| Management Instructions | `management_instructions`, `management_instruction_recipients` | Current browser key `alm_management_instructions`; recipient-based access must be enforced in RLS. |
| Tenders | `tenders`, `tender_folders`, `tender_documents` | Current code labels this module independent from projects; current `tenders` table has no `project_id`. Keep company-wide until business owner confirms otherwise. |
| Custom subcontractor trades | No confirmed dedicated table | Current key `alm_subcontractor_trades`; decide between a normalized lookup table and controlled configuration. |
| Company logo | No confirmed company-settings table | Store file in private Storage and add a controlled company settings record/path. |
| User profiles and active status | `app_users` | Match profile by `user_id = auth.uid()`; current users are test identities, not final production roster. |
| Roles / permissions / project access | No complete normalized model identified | Proposed `app_roles`, `role_permissions`, `user_project_access`, optional `user_permission_overrides`. |
| Audit trail | No table identified | Proposed append-only `audit_log`. |

## 3. IndexedDB file-store mapping

The inspected application contains these logical file databases/stores:

| Current file area | Current functions observed | Proposed Storage path pattern |
|---|---|---|
| Documents | `saveDocumentFile`, `getDocumentFile`, `deleteDocumentFile` | `projects/{project_id}/documents/{record_id}/{filename}` |
| Drawings | `saveDrawingFile`, `getDrawingFile`, `deleteDrawingFile` | `projects/{project_id}/drawings/{record_id}/{filename}` |
| Reports | `saveReportFile`, `getReportFile`, `deleteReportFile` | `projects/{project_id}/reports/{record_id}/{filename}` |
| Variation PDFs | `saveVariationPDF`, `getVariationPDF`, `deleteVariationPDF` | `projects/{project_id}/variations/{variation_id}/{filename}` |
| Tender files | `saveTenderFile`, `getTenderFile`, `deleteTenderFile` | `tenders/{tender_id}/{filename}` (company/tender access policy required) |

These paths are proposals. Before implementation, confirm whether records can have multiple attachments, whether revisions replace or preserve prior files, and how orphaned files are cleaned up. Storage access must be checked against the parent database record; an unguessable path is not an authorization control.

## 4. Cross-module relationships to preserve

- Project deletion currently gathers related attachment references before removing the project metadata. In the server model, deletion must become a controlled transactional/archive workflow; do not cascade-delete files or business records without an approved retention rule.
- Documents, drawings, reports, variation PDFs, and tender files have separate file handlers today. The migration should provide one common Storage service while retaining module-specific validation and UI behavior.
- Subcontractor progress stages depend on work items, which depend on subcontractors. Authorization must be checked through the parent chain.
- Variation payment stages depend on variations. Payment-stage access must never be broader than the parent variation's access.
- Management instructions have recipients. Recipient visibility must be enforced in the database, not merely by filtering the interface.
- Dashboard totals and project summaries must be computed from server-authorized records so they cannot reveal counts or values from inaccessible projects.

## 5. Items that cannot yet be mapped safely

1. **Procurement:** no independent procurement table was confirmed. Clarify whether procurement is a workflow over tenders, BOQ, equipment, or a new register.
2. **Subcontractor trade list:** decide if trades are global company configuration or project-specific values.
3. **Company logo/settings:** decide whether ALM may have one company-wide logo or multiple entities/brands.
4. **Management tasks and meetings:** confirm which records are company-wide, project-linked, or private to selected participants.
5. **Progress picture bytes:** inspect the current implementation and data shape before selecting a final upload strategy.
6. **Tenders:** confirm company-wide vs project-linked scope. Current application code explicitly labels tenders independent from projects and the current table has no `project_id`.
7. **Weekly report identity:** confirm whether week numbers restart annually and whether the reporting period is uniquely defined by `start_date`/`end_date` or `report_date`.

## 6. Migration sequence recommended from the dependency map

1. Authentication and employee profile lookup.
2. Projects and project assignment controls.
3. Common file/Storage service and document/drawing/report metadata.
4. Weekly reports and progress pictures.
5. Manpower and equipment.
6. Subcontractors, work items, and progress stages.
7. Payments, variations, and variation payment stages.
8. BOQ and reports.
9. Tenders and tender files after scope decision.
10. Management tasks, meetings, instructions, and recipient access.
11. Dashboard, cross-module summaries, and exports.

This sequence is intended to reduce dependency risk. The exact order can change after inspecting the remaining module payloads and UI workflows.

## 7. Safety boundary

No Supabase schema, row-level security policy, Storage policy, Auth user, production data, live branch, or deployment has been changed by preparing this map. This document is for review and will be followed by exact column/payload mapping and migration proposals.
