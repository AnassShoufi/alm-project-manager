# ALM ERP — Live Database Relationship & Constraint Validation

**Branch:** `alm-erp-production`  
**Database:** Supabase project `wzgwpzzdurccghdudedi`  
**Audit date:** 12 December 2026  
**Method:** Read-only PostgreSQL catalog queries against `pg_constraint` and `information_schema.columns`.  
**Execution boundary:** No DDL, DML, RLS, Storage, Auth, or production application changes were made.

## 1. Why this validation was performed

The previous payload map was a draft. This review validates the actual foreign-key definitions, primary keys, unique constraints, and selected check constraints in the live database. Foreign-key definitions below come from `pg_constraint` using `pg_get_constraintdef`, avoiding ambiguous joins on constraint names.

## 2. Verified relationship graph

### Project-owned direct tables

The following direct relationships are confirmed:

- `boq_files.project_id → projects.id` (CASCADE)
- `boq_folders.project_id → projects.id` (CASCADE)
- `documents.project_id → projects.id` (CASCADE)
- `document_folders.project_id → projects.id` (CASCADE)
- `drawings.project_id → projects.id` (CASCADE)
- `drawing_folders.project_id → projects.id` (CASCADE)
- `report_files.project_id → projects.id` (CASCADE)
- `report_folders.project_id → projects.id` (CASCADE)
- `weekly_reports.project_id → projects.id` (CASCADE)
- `payments.project_id → projects.id` (CASCADE)
- `variations.project_id → projects.id` (CASCADE)
- `manpower_records.project_id → projects.id` (CASCADE)
- `equipment.project_id → projects.id` (CASCADE)
- `subcontractors.project_id → projects.id` (CASCADE)
- `project_todos.project_id → projects.id` (CASCADE)
- `project_progress_picture_links.project_id → projects.id` (CASCADE)

The corresponding direct tables should authorize against the project UUID and the operation-specific permission, not merely against a client-supplied project name or numeric legacy ID.

### Folder and file composite relationships

| Child | Verified FK | Delete behavior |
|---|---|---|
| `boq_files` | `(project_id, folder_id) → boq_folders(project_id, id)` | SET NULL |
| `boq_folders` | `(project_id, parent_id) → boq_folders(project_id, id)` | RESTRICT |
| `documents` | `(project_id, folder_id) → document_folders(project_id, id)` | CASCADE |
| `document_folders` | `(project_id, parent_id) → document_folders(project_id, id)` | CASCADE |
| `drawings` | `(project_id, folder_id) → drawing_folders(project_id, id)` | RESTRICT |
| `drawing_folders` | `(project_id, parent_id) → drawing_folders(project_id, id)` | RESTRICT |
| `report_files` | `(project_id, folder_id) → report_folders(project_id, id)` | RESTRICT |
| `report_folders` | `(project_id, parent_id) → report_folders(project_id, id)` | RESTRICT |
| `tender_documents` | `(tender_id, folder_id) → tender_folders(tender_id, id)` | RESTRICT |
| `tender_folders` | `(tender_id, parent_id) → tender_folders(tender_id, id)` | RESTRICT |

The composite keys prevent a file or child folder from being attached to a folder belonging to another project/tender, provided the application sends the correct parent IDs. They do not replace RLS authorization.

### Indirect parent chains

- `subcontractor_work_items.subcontractor_id → subcontractors.id`
- `subcontractor_progress_stages.work_item_id → subcontractor_work_items.id`
- `variation_payment_stages.variation_id → variations.id`
- `management_instruction_recipients.instruction_id → management_instructions.id`

Therefore, scope checks for subcontractor work items/stages must traverse to `subcontractors.project_id`; variation payment-stage access must traverse to `variations.project_id`. Management recipient visibility must be evaluated through the parent instruction and the recipient identity model.

### Company-wide tender relationship

- `tender_folders.tender_id → tenders.id`
- `tender_documents.tender_id → tenders.id`

Tender rows have no project parent. Their authorization must use the separately approved explicit tender grants; project membership must not grant tender access.

## 3. Verified primary/unique constraints and relevant checks

| Table | Verified constraint | Consequence |
|---|---|---|
| `weekly_reports` | UNIQUE `(project_id, week_number)` | Same week number cannot recur for a project in a later year. Annual recurrence remains a business decision. |
| `project_progress_picture_links` | UNIQUE `(project_id)` | At most one row per project; confirm whether this table is intentionally one link/configuration row or whether multiple picture-link records are required. |
| `variations` | UNIQUE `(project_id, variation_number)` | Variation numbering is unique within a project. |
| `subcontractor_progress_stages` | UNIQUE `(work_item_id, stage_no)` | Stage numbers are unique per work item. |
| `management_instruction_recipients` | UNIQUE `(instruction_id, recipient_name)` | Recipient display name is currently part of uniqueness; it is not a stable authenticated identity. |
| `management_tasks`, `management_meetings`, `management_instructions` | UNIQUE `(legacy_id)` | Legacy IDs can support idempotent imports, subject to null/duplicate handling. |
| `projects` | progress between 0 and 100; status in Active/Delayed/On Hold/Completed | Validate exact allowed values in the UI/service layer. |
| `equipment` | status in Operational/Under Maintenance/Out of Service/Available; deployment status in On Site/In Transit/Standby/Demobilized | UI values must match the database exactly. |
| `tenders` | status in New/Under Preparation/Submitted/Under Review/Won/Lost | UI values must match the database exactly. |
| `tender_documents` | revision >= 0; status in Submitted/Under Review | Do not submit other status values without a reviewed schema change. |
| `variations` | status in Draft/Submitted/Under Review/Approved/Rejected | Keep approval state transitions separate from ordinary editing. |
| `manpower_records` | manpower >= 0; end_date >= start_date when both present | Validate non-negative headcount and valid period. |
| `weekly_reports` | week_number > 0; end_date >= start_date; rain_stoppage_hours >= 0 | Validate period and numeric fields before insert/update. |

## 4. Schema issues requiring resolution before implementation

### 4.1 BOQ folder deletion: composite SET NULL conflicts with NOT NULL project_id

The live constraint is:

`boq_files(project_id, folder_id) REFERENCES boq_folders(project_id, id) ON DELETE SET NULL`

But `boq_files.project_id` is NOT NULL. PostgreSQL's default composite `SET NULL` action applies to the referencing columns in the FK, including `project_id`, unless a column list is explicitly specified. Deleting a folder that has BOQ file rows may therefore attempt to null the required project_id and fail.

**Recommendation:** do not rely on folder deletion behavior in the frontend until this is corrected in a reviewed migration. The intended behavior likely needs to null only `folder_id` (where supported by the target PostgreSQL version) or use a controlled reassignment/RESTRICT workflow. No change has been made.

### 4.2 Inconsistent folder deletion semantics

Current behavior differs by module:
- Document folder deletion cascades to child folders and documents.
- Drawing and report folder deletion is restricted while children/files remain.
- BOQ file folder deletion uses the problematic composite SET NULL behavior.
- Tender folder deletion is restricted while children/documents remain.

This may be intentional, but it must be standardized or explicitly reflected in UI confirmation and deletion workflows before production.

### 4.3 Progress-picture cardinality

The unique constraint on `project_progress_picture_links.project_id` allows one row per project. Confirm whether the current UI stores one Google Drive folder/link per project or expects multiple individual picture links. The database constraint alone does not answer the business requirement.

### 4.4 Management recipient identity

`management_instruction_recipients` currently enforces uniqueness by `recipient_name`, not recipient Auth UUID. Display names can change or collide. The drafted management identity migration adds identity-related columns, but the live relationship and migration plan must be reviewed together before recipient-based RLS is authored.

### 4.5 Storage object relationships

The file metadata tables hold object paths, but Storage authorization still requires a reliable link from each object path to its metadata row and parent project/tender. A folder path prefix by itself must not be treated as proof of access. Legacy `MANHATTAN/...` objects remain subject to explicit metadata linkage and a compatibility plan.

## 5. Implementation mapping implications

- Use the returned database UUID for newly inserted project/tender/variation records; retain old browser IDs only in the intended legacy fields where available.
- For project folders, always send both the owning project UUID and folder ID in child-row inserts/updates.
- For tender folders, always send both tender UUID and folder ID.
- For indirect children, authorize and query through the verified parent chain.
- Keep database-managed `created_by` and timestamps server-controlled; do not trust browser-supplied actor IDs.
- Preserve existing JSONB shapes for weekly report sections until an explicit data-contract review is complete.
- Do not infer UI payload semantics from the schema alone; each module's form and save/edit handler still needs direct source mapping.

## 6. Audit boundaries and next safe work

This report validates the live database relationship/constraint layer. It does not yet claim that every UI field has been matched to a live column, nor does it approve any schema change.

Next safe work:
1. Inspect each module's exact create/update/delete handlers and form payloads.
2. Reconcile their legacy IDs, date formats, numeric values, statuses, and JSONB shapes with the verified columns above.
3. Decide the BOQ folder deletion behavior and progress-picture cardinality.
4. Finalize the browser-local import/export mapping and object integrity checks.
5. Only then draft a reviewed implementation contract and test plan.

No migrations were applied. No live data was modified. No RLS/Storage policies, Auth users, frontend code, `main`, or Production deployment were changed.
